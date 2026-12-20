import { apiConnectionDetail, apiErrorDetail, apiRequest, olderBackendMessage, releaseBackendMessage } from './api-client';
import { deployment, storeCommandVersion } from './shared/deployment';
import { controlState, loadControlPresets, loadDisplay } from './control-state';
import { editLocalPreference, promptPreferences } from './local-preferences';
import { controlPresetLimit, parseControlResult, type ControlAction, type ControlResult } from './shared/controls';
import { effectKeys, neutralEffects } from './shared/effects';
import { toWorker } from './shared/messages';
import { explicitPreference } from './shared/preferences';
import { parseInterpretation, silentFeatures, type CaptureStatus } from './shared/types';
import { isolationNotice, unsupportedIsolation } from './shared/unsupported-command';
import type { VoiceAudio } from './shared/voice-audio';

export class CommandFeedbackError extends Error {}
type CommandResult = { before?: import('./control-state').Capture; message: string; status?: CaptureStatus; transcript?: string };
type Options = { example?: ControlAction[]; signal: AbortSignal; sessionId?: string; applying?: () => void };

function legacyResult(input: unknown, effects: typeof neutralEffects): ControlResult {
  const result = parseInterpretation(input, effects);
  const changes = result.mode === 'reset' ? neutralEffects : result.patch;
  const actions: ControlAction[] = [];
  for (const key of effectKeys) {
    if (changes[key] === undefined) continue;
    actions.push({ control: key === 'reverbMix' ? 'reverb.amount' : key, operation: 'set', value: changes[key] });
  }
  return { actions, summary: result.summary, unsupported: result.unsupported };
}

export async function runNaturalCommand(input: string | VoiceAudio, options: Options): Promise<CommandResult> {
  const audio = typeof input === 'string' ? undefined : input;
  const prompt = typeof input === 'string' ? input.trim() : '';
  if (!audio && (!prompt || prompt.length > 500)) throw new CommandFeedbackError('Try a short audio command of up to 500 characters.');
  options.signal.throwIfAborted();
  const reply = await toWorker({ type: 'GET_STATUS' });
  if (!reply.ok || reply.status.phase !== 'capturing' || (options.sessionId && reply.status.session.id !== options.sessionId)) {
    throw new CommandFeedbackError('Select a playing tab with the musicmonkey icon first.');
  }
  const capture = reply.status;
  const preference = explicitPreference(prompt);
  if (preference) {
    options.signal.throwIfAborted();
    await editLocalPreference({ text: preference });
    return { message: 'Preference saved on this device.' };
  }

  if (unsupportedIsolation(prompt)) return { message: `Unsupported · ${isolationNotice}` };

  const [display, saved, localPreferences] = await Promise.all([
    loadDisplay(), loadControlPresets(), audio ? undefined : promptPreferences(prompt).catch(() => undefined),
  ]);
  options.signal.throwIfAborted();
  const { session, effects, revision, features, outputPaused } = capture;
  let result: ControlResult;
  let legacy = false;
  let transcript: string | undefined;
  const request = { currentEffects: effects, audioFeatures: session.muted || outputPaused ? silentFeatures : features, localPreferences };
  const { effects: _effects, ...settings } = controlState(capture, display);
  const names = (rows: readonly { name: string }[]) => rows.map(row => row.name)
    .filter(name => !/[\u0000-\u001f\u007f]/.test(name)).slice(0, controlPresetLimit);
  if (options.example) {
    result = { actions: options.example, summary: 'Fixed example', unsupported: [] };
  } else {
    const deadline = AbortSignal.timeout(15_000);
    const signal = AbortSignal.any([options.signal, deadline]);
    try {
      const command = { ...request, controls: {
        ...settings, savedAudio: names(saved.audio), savedEq: names(saved.eq), youtubeWatch: session.platform === 'youtube',
      } };
      let response = audio ? await apiRequest('/api/interpret/voice', { ...command, audio }, signal)
        : await apiRequest('/api/interpret/v2', { ...command, prompt }, signal);
      if (response.status === 404 && deployment.mode === 'development') {
        if (audio) throw new CommandFeedbackError('Voice commands need the updated musicmonkey API. Redeploy the backend or start the updated local proxy.');
        legacy = true;
        await response.body?.cancel();
        response = await apiRequest('/api/interpret', { ...request, prompt }, signal);
      }
      if ([400, 401, 404].includes(response.status) && deployment.mode !== 'development') {
        const health = await fetch(new URL('/health', deployment.apiBaseUrl), {
          credentials: 'omit', redirect: 'error', signal,
        }).catch(() => undefined);
        if (health?.ok && health.headers.get('X-MoodShift-Release') !== storeCommandVersion) throw new CommandFeedbackError(releaseBackendMessage);
      }
      if (!response.ok) throw new CommandFeedbackError(await apiErrorDetail(response));
      const body = await response.json();
      if (audio) {
        const { transcript: spoken, ...plan } = body;
        result = parseControlResult(plan);
        if (typeof spoken !== 'string' || spoken.length > 500 || (!spoken.trim() && result.actions.length)) throw new Error('Invalid transcript.');
        transcript = spoken.trim();
      } else result = legacy ? legacyResult(body, effects) : parseControlResult(body);
    } catch (error) {
      options.signal.throwIfAborted();
      if (deadline.aborted) throw new CommandFeedbackError('Gemini timed out. Try again.');
      if (error instanceof TypeError) throw new CommandFeedbackError(await apiConnectionDetail(options.signal));
      throw error;
    }

  }

  if (transcript && unsupportedIsolation(transcript)) return { message: `Unsupported · ${isolationNotice}`, transcript };
  const limitation = result.unsupported.length ? ` Unsupported · ${result.unsupported.join(', ')}${legacy ? ` ${olderBackendMessage}` : ''}` : '';
  if (!result.actions.length) return { message: result.summary + limitation, transcript };
  options.signal.throwIfAborted();
  options.applying?.();
  const changed = await toWorker({ type: 'APPLY_CONTROLS', sessionId: session.id, baseRevision: revision,
    actions: result.actions, expectedDisplay: display });
  if (!changed.ok) throw new CommandFeedbackError(changed.message);
  let confirmation = result.summary;
  const pitch = changed.status.tuning?.pitch;
  if (pitch && result.actions.every(action => action.control.startsWith('pitch.'))) {
    confirmation = pitch.enabled ? `Pitch ${pitch.semitones > 0 ? '+' : ''}${pitch.semitones.toFixed(1)} st.` : 'Pitch off.';
  }
  const notices = changed.notices ?? [];
  const message = notices.length ? `${changed.applied ? 'Settings updated. ' : ''}${notices.join(' ')}`
    : changed.applied ? `Applied ✓ · ${confirmation}` : `Already set. ${confirmation}`;
  return { before: capture, message: message + limitation, status: changed.status, transcript };
}
