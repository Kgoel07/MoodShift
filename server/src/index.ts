import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { interpret, interpretControls, interpretStoreControls, interpretStoreVoice, interpretVoice, ProxyError, type ModelConfig } from './interpret.js';
import { controlRequestSchema, requestSchema, storeControlRequestSchema, storeVoiceRequestSchema, voiceRequestSchema } from './schema.js';
import { extensionOrigin, type AccessPolicy } from './access.js';
import { installationHeader, installationId, platformIp } from './rate-limit.js';
import { validVoiceDuration } from './voice-duration.js';
import type { VoiceAudio } from '../../extension/src/shared/voice-audio.js';

export function createApp(config: ModelConfig, fetcher: typeof fetch = fetch,
  policy: AccessPolicy = { mode: 'local' }) {
  const app = express();
  let active = 0;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.vary('Origin');
    const origin = req.get('Origin');
    if ((origin === undefined && policy.mode !== 'local' && req.path.startsWith('/api/'))
      || (origin !== undefined && (!extensionOrigin.test(origin) || (policy.origins && !policy.origins.has(origin))))) {
      res.status(403).json({ error: 'This browser origin is not allowed.', code: 'origin_denied' });
      return;
    }
    if (origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', `Content-Type, ${installationHeader}`);
      res.set('Access-Control-Expose-Headers', 'X-MoodShift-Controls, X-MoodShift-Voice, X-MoodShift-Release, Retry-After');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(origin ? 204 : 403);
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.set('X-MoodShift-Controls', '2');
    res.set('X-MoodShift-Voice', '1');
    res.set('X-MoodShift-Release', '3');
    res.json({ ok: true, aiEnabled: policy.aiEnabled !== false, aiConfigured: Boolean(config.apiKey), model: config.model });
  });
  const handleInterpretation = <T extends { localPreferences?: string[] }>(schema: ZodType<T>,
    run: (request: Omit<T, 'localPreferences'>, config: ModelConfig, fetcher: typeof fetch,
      signal: AbortSignal, preferences: string[]) => Promise<unknown>): RequestHandler => async (req, res) => {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Send application/json.' });
      return;
    }
    const request = schema.safeParse(req.body);
    if (!request.success) {
      res.status(400).json({ error: 'Provide a valid command and current audio settings.', code: 'invalid_command' });
      return;
    }
    if (policy.mode !== 'local' && 'audio' in request.data && !validVoiceDuration(request.data.audio as VoiceAudio)) {
      res.status(400).json({ error: 'Send a valid Opus voice recording of up to eight seconds.', code: 'voice_duration' });
      return;
    }
    if (policy.aiEnabled === false) {
      res.status(503).json({ error: 'Online commands are temporarily disabled.', code: 'ai_disabled' });
      return;
    }
    if (!config.apiKey) {
      res.status(503).json({ error: 'Gemini is not configured on this cloud backend.', code: 'gemini_not_configured' });
      return;
    }
    if (active >= 8) {
      res.set('Retry-After', '2').status(429).json({ error: 'Online commands are busy.', code: 'ai_busy', retryAfter: 2 });
      return;
    }
    const controller = new AbortController();
    res.once('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    active++;
    try {
      if (policy.mode !== 'local') {
        const installation = req.get(installationHeader);
        const ip = platformIp(req.get('x-vercel-forwarded-for'));
        if (!installation || !installationId.test(installation) || !ip) {
          res.status(400).json({ error: 'Missing installation ID or platform network identity.', code: 'client_identity' });
          return;
        }
        let retryAfter: number;
        try { retryAfter = await policy.limit(ip, installation, controller.signal); }
        catch {
          if (!controller.signal.aborted) res.status(503).json({ error: 'Usage protection is unavailable.', code: 'quota_unavailable' });
          return;
        }
        if (controller.signal.aborted) return;
        if (retryAfter) {
          res.set('Retry-After', String(retryAfter)).status(429)
            .json({ error: 'AI usage limit reached.', code: 'ai_rate_limited', retryAfter });
          return;
        }
      }
      const { localPreferences = [], ...audioRequest } = request.data;
      const preferences = [...new Set(localPreferences)];
      const result = await run(audioRequest, config, fetcher, controller.signal, preferences);
      if (!controller.signal.aborted) res.json(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ProxyError) res.status(error.status).json({ error: error.message, code: error.code });
      else res.status(500).json({ error: 'The MoodShift proxy could not interpret the request.' });
    } finally { active--; }
  };
  app.post('/api/interpret', express.json({ limit: '8kb', inflate: false }), handleInterpretation(requestSchema, interpret));
  app.post('/api/interpret/v2', express.json({ limit: '12kb', inflate: false }), handleInterpretation(controlRequestSchema, interpretControls));
  app.post('/api/interpret/voice', express.json({ limit: '144kb', inflate: false }), handleInterpretation(voiceRequestSchema, interpretVoice));
  app.post('/api/store/interpret/v2', express.json({ limit: '12kb', inflate: false }), handleInterpretation(storeControlRequestSchema, interpretStoreControls));
  app.post('/api/store/interpret/voice', express.json({ limit: '144kb', inflate: false }), handleInterpretation(storeVoiceRequestSchema, interpretStoreVoice));

  const inputErrors: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = error.status === 413 ? 413 : error.status === 415 ? 415 : 400;
    res.status(status).json({ error: status === 413 ? 'Request body is too large.' : 'Send an uncompressed JSON body.' });
  };
  app.use(inputErrors);
  return app;
}
