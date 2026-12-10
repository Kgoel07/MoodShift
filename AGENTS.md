# AGENTS.md — MoodShift Chrome Web Store release

Read [PRD.md](PRD.md) before editing. This branch ships the Chrome release. Preserve the existing UI and capture architecture, and keep the full project on main. Review both development and production builds and report actual test results.

## Extension architecture

- Keep Manifest V3 and Chrome 116+ support. Build locally packaged TypeScript, HTML, CSS, and the Signalsmith Stretch WebAssembly module with esbuild.
- Start capture only from the toolbar action on the selected tab. The worker opens the side panel, manages one session, obtains the tab stream ID, and sends it to the offscreen document for redemption. The action has no popup. Keep the live stream, AudioContext and DSP offscreen so panel closure and worker suspension leave capture running.
- Use one destination. Preserve Original/Modified branch behavior, Pitch and EQ, locally generated reverb, echo, filtering, distortion, and output limiting. Acknowledge effect updates after scheduling DSP changes. Reject stale session or revision updates.
- Keep chord estimation local to captured audio across sites. Treat the chord display as recent estimates and align it with output latency. Keep guitar and piano diagrams. LRCLIB requests are only for lyrics.
- Preserve local settings, sound preferences, custom presets, and Home layout. Readers must tolerate obsolete values in saved records and retain supported settings.

## Gemini and release build

- Keep local development on loopback and production Gemini transport on the configured Vercel HTTPS origin. Never put backend secrets or demo credentials into extension code or build variables.
- Validate text and microphone inputs, model output, and setting changes. Gemini response JSON describes registered control operations with bounded values. Apply only to the current capture and preserve local playback when the provider fails. Report isolation requests as unsupported.
- Package only extension files and `THIRD_PARTY_LICENSES.txt`. Review host permissions, local executables, policy and provider disclosures, and the release checklist before submission. Changes to deployments and credentials require separate authorization.

## Verification

Run `npm install`, development and production builds, `npm run typecheck`, `npm test`, and proxy health. Use the browser integration suite for real Chrome capture, DSP, command feedback, settings, and playback timing. Use authorized media. Record fixture results separately from external providers and subjective listening in [TEST_RESULTS.md](TEST_RESULTS.md).
