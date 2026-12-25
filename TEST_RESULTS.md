## Homepage scrolling and section shortcuts

Playwright with local Chrome on Windows passed at 1440 × 900 and emulated 390 × 844. A single wheel step advanced one section. After tuning sensitivity, repeated wheel input moved from section two to four, reversed to two and advanced to five, settling exactly at each boundary. The How it works shortcut, active indicator, idle fade, mobile inner scroll, simulated swipe and reduced motion passed. No page or console errors appeared. Physical trackpads and mobile hardware remain untested.

## musicmonkey 1.0.7 · December 24, 2026

The [production report](chrome-store-release/testing/production-test-report.md) supersedes the earlier simulated 1.0.7 checks. Windows Chrome 159 loaded the extracted ZIP with real tab capture, three tabs, monitor switching, pitch, EQ, reverb, preset restart, reload and cleanup. The 19-file archive, three builds, typecheck, 145 unit tests, npm audit, local website and proxy checks passed. Store lyrics tests were retired for this runtime. Hardware, listening, long sessions and Store lifecycle remain pending.

## musicmonkey 1.0.4 · Lyrics privacy and final Store package · 2026-12-22

- **Build and package passed.** Dependency install and audit (zero reported vulnerabilities), typecheck, 145 tests in 18 files, local/cloud/Store builds and the 19-file ZIP passed. The [candidate](chrome-store-release/musicmonkey-1.0.4.zip) has SHA-256 `0cc6bb626426fde0573629cc8627c60b0a064436289583286e71d9fd06c8fbeb`.
- **Chrome 159 fixtures passed.** The extracted package kept Listen free of lyric lookups, canceled stale work, followed visible track changes and retained synchronized previews. Verified capture, source switch, pause/seek, Stop, reload, offline preset restart, pitch, EQ and reverb. Local and cloud command tests used mocked inference. Loopback health and the local responsive landing demo passed.
- **External checks.** Live LRCLIB ranking, seeks, alternate selection and cache reuse passed using a synthesized timing source after a fixture readiness fix. Public pages returned HTTP 200, but home and privacy still advertised Chords and omitted LRCLIB.
- **Pending.** Owner deployment and declarations, real Store lifecycle, physical devices, macOS, subjective listening and long CPU/memory tests. See the [1.0.4 report](chrome-store-release/testing/production-test-report.md). Earlier entries below describe historical builds.

## Lyric recording alignment and Espresso video regression

- **PASS (live provider metadata)** - LRCLIB returned two 201-second recordings reusing studio timestamps for the official Espresso video (`eVli-tstM5E`). Comparing matching timestamps against [video timing metadata](https://www.lyricdown.com/lrc/sabrina-carpenter-espresso-official-video-17705913) yielded consistent offsets near 13.8 seconds. The revised live lookup requests the 175-second recording, selects the original single, and aligns the first timestamp from 8.63 to 22.43 seconds (reference 22.42). Distinct alternatives remain available and identical compilation timings are collapsed. No song lyrics were persisted in the repository.
- **PASS (fixture)** - Chrome 159 compiled Store panel requested the correct studio duration, kept the video intro blank, showed the active line in Listen and Lyrics after the shift, followed seeks, and cleared the outro and ads. Unit regression coverage includes independent playback-rate compensation, other video IDs, and consistent versus ambiguous player-caption anchors.
- **PASS** - Dependency install (zero vulnerabilities), typecheck, all 141 unit tests, development, connected and Store builds, 19-entry package checks and proxy health HTTP 200. The real Chrome Store capture and DSP regression passed, including navigation, panel scrolling, pause/seek/reset, source switching and Stop. The developer Chrome fixture also passed command feedback, metadata, captions, chord analysis and fake-device voice capture.
- **NOT RUN** - Subjective listening to the actual commercial music video and Store publication. The corrected timing is based on the live provider response and independent video timestamp metadata. The updated package remains local.

## musicmonkey 1.0.3 · Lyrics restoration

- **PASS** — Offline dependency install, TypeScript, all 138 Vitest tests, development, connected production and Store builds. Dependency audit reported zero vulnerabilities. The 19-entry package passed the LRCLIB-only permission, CSP and file checks. Loopback proxy health returned HTTP 200 with AI disabled.
- **PASS (fixture)** — Chrome 159 Store capture and DSP smoke with real generated audio, track reset, pause, seek, stale edits, tab switching and Stop. All four pages fit at five panel sizes and preserve individual scroll positions. The development fixture also passed command failures, unsupported responses, fake-device voice capture, settings reopening, cross-player metadata, page captions and local chord analysis.
- **PASS (fixture)** — The compiled Store UI with simulated lyric lookup and playback showed the same current lyric in Listen and the highlighted Lyrics line. It followed forward and backward seeks, cleared during blank intervals and ads, and had no Lyrics/Chords switch. Panel widths of 320, 375 and 512 px passed navigation and scrolling checks.
- **NOT RUN** — Live external LRCLIB requests, physical macOS or mobile hardware, subjective listening, long-session checks and Store publication. The initial sandboxed browser attempts timed out before Chrome connected; the real Chrome integration subsequently passed outside that sandbox. Website policy changes are local pending deployment.

## musicmonkey 1.0.2 · Offline release

- **Passed** on Node 22. Clean install, TypeScript, 138 tests in 18 suites, local, connected developer and Store builds, dependency audit with zero reported vulnerabilities. All 19 ZIP files matched the Store output. Repeated packaging produced the same SHA-256.
- **Passed** in standalone Chromium with generated audio. Pitch processing, live sweep, bypass and equalizer response at 44.1 and 48 kHz. The test used the packaged processor.
- **Passed** with simulated Chrome APIs against the compiled Store panel. Listen, Effects and Presets fit at 320, 375 and 411 px. A saved page-lyrics selection fell back to Listen. Arrow keys wrapped between Listen and Presets. The fixture logged no page errors or outside requests. Store screenshots use sample playback data.
- **Blocked** on this managed browser. Administrator policy rejected loading unpacked extensions. Verify real tab capture, track changes and ads, long sessions, restarts, permissions and network behavior on Windows and macOS before submission. The public privacy page still described version 1.0.1 during this review.

## Homepage record, profile colors and scrollbar polish · December 21, 2026

- **PASS** — Chrome checked all eight viewport sizes from 360 × 780 to 1920 × 1080. The enlarged homepage record's center logo remained clear of the player. Record rotation and active playback caused no extra desktop scrolling. Screenshots were visually reviewed.
- **PASS** — Each of the four profile colors changed the Listening Room while the homepage controls and animated rings retained their amber palette.
- **PASS** — The outer scrollbar was hidden. Smaller panes retained their internal scrollbars, and smooth section scrolling, anchors, keyboard, touch and reduced motion passed.
- **PASS** — Typecheck and all 138 unit tests. The development and production build results are recorded below. The changes are available in the local preview pending review.

## Viewport-sized landing panes and waveform rendering · December 21, 2026

- **PASS** — Chrome 159 checked all eight homepage sections at 1920 × 1080, 1440 × 900, 1366 × 768, 1280 × 720, 1024 × 600, 768 × 1024, 390 × 844 and 360 × 780. Each section equals its viewport height and aligns with the next section. Longer content scrolls within its own pane on smaller displays. No horizontal overflow occurred.
- **PASS** — Normal and fast wheel gestures advance one pane, with measured intermediate scroll positions and exact resting positions. Native touch, Page Down, anchor links, inner-pane scrolling and reduced motion passed. Playing audio continued across pane transitions and the mini-player appeared where expected.
- **PASS** — The animated vinyl rings rendered with transparent navigation and no clipping at the hero's top boundary. The four-track demo, actual pitch/reverb, seek, volume, presets, A/B playback, and responsive controls passed again in Chrome without console errors. Screenshots were visually reviewed.
- **PASS** — Offline dependency install, typecheck, 138 unit tests, development, production and Store builds, and loopback proxy health (HTTP 200 with AI disabled). Extension source remains at the previously tested commit.
- **NOT RUN** — Physical mobile hardware and subjective listening. Production deployment was held for the user's review.

## Landing page quick effects and licensed song selection · December 20, 2026

- **PASS** — Chrome 159 verified actual local playback of Rocket, Cipher, Dream Culture and Cold Funk (full recordings by Kevin MacLeod, CC BY 4.0). No audio file is requested before playback or seeking. Source switching reuses one media element and audio graph.
- **PASS** — Hero pitch and reverb controls synchronize with the Listening Room. Original/Live Mix, preset speed, seek, volume, reset, and persistent player work with the packaged songs. No runtime exceptions or console errors were reported.
- **PASS** — The 1440 × 900, 768 × 1024, 390 × 844 and 360 × 780 layouts fit without horizontal overflow. Desktop, tablet and phone screenshots were visually reviewed. The headline and credits page were checked, and all HTML links and assets resolved.
- **PASS** — TypeScript and all 138 unit tests. The preceding side-panel refinement was also verified against all three extension builds, as recorded below.
- **NOT RUN** — Subjective listening with physical output equipment and external providers. NCS recordings were excluded because the label's free policy does not cover an interactive music player or remix demonstration.

## Local side-panel scrolling refinement · December 20, 2026

- **PASS** — Offline dependency install, TypeScript, all 138 Vitest tests, development, production and offline Store builds.
- **PASS** — Real Chrome 159 regression on the development, production-connected and offline Store builds. All four pages kept the source header at the top and navigation at the viewport bottom at 320 × 480, 512 × 822, 512 × 1040, 375 × 540 and 375 × 834. Only content scrolled, attempts to scroll the document were ignored, and per-page scroll position survived navigation. Effects tabs render Shape, Space, Pitch and Grit.
- **PASS** — Chrome capture, DSP, per-track resets, tab switching, Stop, settings and panel reopening. The development fixture also verified command failure and fake-device microphone handling with mocked Gemini, and saved presets persisted across Chrome restart. The production-connected fixture verified host permissions and command request identification.
- **PASS (fixture)** — Loopback proxy health returned HTTP 200 with AI disabled.
- **NOT RUN** — Physical user-profile reproduction, macOS, external providers and subjective listening. The extension refinements are local only.

The preceding website commit `c033e7a` was pushed to `release/v1.0.0` and Vercel reported the production deployment ready. The live `musicmonkey.net` homepage, privacy, support, install, licenses and notices endpoints returned HTTP 200.

## First-party website links · December 20, 2026

- **PASS** — Static HTTP serving returned HTTP 200 for the homepage, `/privacy/`, `/support/`, `/install/`, `/licenses/`, and the license notices. All HTML links and local assets resolved. No public HTML link targets the project's GitHub repository.
- **PASS** — Chrome 159 verified navigation to all four information pages and returning home, at 1440 × 900 and 390 × 844, with no reported runtime exceptions or horizontal overflow.
- **PASS** — Offline dependency install, TypeScript, 138 unit tests, development, production and offline Store builds, the Store Chrome capture smoke suite, and local proxy health. The development LRCLIB client now identifies musicmonkey by its public website.
- **NOT RUN** — External provider playback and subjective listening. The preview ZIP remains tester-only.

## Landing page redesign · December 20, 2026

Windows, Node 22.20.0 and Chrome 159.0.8154.112. The landing redesign is independently served from `landing/` and reuses the existing bundled pitch and reverb implementations. Extension and server source files were not edited.

- **PASS** — Offline `npm install`, TypeScript, all 138 Vitest tests in 18 files, development, production and offline Store builds.
- **PASS** — Chrome DevTools Protocol landing-page test against the real static site, using generated stereo audio. The 1920 × 1080, 1440 × 900, 1280 × 720, 768 × 1024, 390 × 844 and 360 × 780 viewports rendered without horizontal overflow. The browser checked initial silence, all navigation items and preview installation dialogs, play/pause, seek, volume, mute, four preset atmospheres, manual pitch/reverb/bass/treble, Original/Live Mix, reset, track switching, signal-driven canvas changes, persistent player synchronization, product screenshot switching and reduced motion. No browser exceptions or console errors were reported. Desktop and mobile full-page and active mix screenshots were captured and visually reviewed.
- **PASS** — Existing development Chrome suite with `MOODSHIFT_COMMAND_TEST=1`, `MOODSHIFT_UI_TEST=1` and `MOODSHIFT_PRESETS_TEST=1`. Real capture, DSP controls, pause/seek/track boundaries, stale updates, tab switching and Stop, panel closure, settings reopening, metadata, captions, chord detection, fake-device microphone capture with mocked Gemini and preset persistence across Chrome restart passed.
- **PASS** — Existing `node tests/chrome-smoke.mjs --store` completed on the offline Store build with real capture, local tone, DSP controls, tab switching and Stop.
- **PASS (fixture)** — Local proxy `/health` returned HTTP 200 with AI disabled on both a disposable loopback port and the required 127.0.0.1:8787 endpoint after stopping the initial sandboxed test server.
- **FAILED (additional existing suite)** — The optional `MOODSHIFT_REDESIGN_TEST=1` browser suite stopped at its side-panel font-loaded assertion (`tests/redesign-browser.mjs:43`), after per-track audio boundary checks passed. This landing-only change does not edit the extension's fonts or side panel.
- **NOT RUN** — External Gemini/LRCLIB or commercial media playback, subjective listening, macOS and physical mobile devices, Chrome Store publication, and production deployment. The landing-page artwork and audio are local. The installation link continues to target the preview ZIP for authorized testers.

## Offline Store candidate 1.0.0

- **PASS** — Node 22.24.0, TypeScript, 138 tests across 18 files, npm audit with zero reported vulnerabilities. Local, developer cloud, connected fixture and offline builds completed. The local proxy health endpoint responded with AI unconfigured.
- **PASS** — The 19-entry ZIP matched the offline output byte for byte. The manifest has no host permissions, static page scripts or voice command. Packaging checks enforce the permission list, self-only connection policy, absence of known online paths, expected assets and a byte-identical bundled pitch processor.
- **PASS** — Standalone Chromium 156 DSP checks on generated audio, including 12 stereo renders, 28 mixed renders, live pitch sweep, EQ and bypass. Localhost UI checks used simulated extension APIs for Listen, Effects, Chords and Presets at 320, 375 and 411 px. No horizontal page overflow, page exceptions or external requests appeared in that fixture.
- **BLOCKED** — Managed Chromium rejected loading unpacked extensions by administrator policy. The dedicated Store capture smoke path requires a compatible browser. Windows, macOS, real playback, offline network inspection on an installed copy, two-hour resource monitoring and Store installation remain open.

## Pitch quality · 0.1.3

Tested with the packaged Signalsmith Stretch 1.3.2 worklet in Chromium 156. The synthetic stereo fixture contains identical channels with a vibrato harmonic series, a chord and short drum attacks. Each profile ran at 44.1 and 48 kHz across ±0.5 and every nonzero integer shift through ±6. Values below are the largest absolute RMS change from the dry fixture during a latency-aligned one-second interval and the highest sample peak in that interval, before the output compressor.

| Window / interval | Formant compensation | Latency | Worst RMS change | Peak |
| --- | --- | ---: | ---: | ---: |
| 80 / 20 ms | On | 100 ms | 7.19 dB | 0.878 |
| 80 / 20 ms | Off | 100 ms | 1.45 dB | 0.913 |
| 100 / 15 ms | Off | 115 ms | 0.55 dB | 0.893 |
| 120 / 15 ms | Off | 135 ms | 0.50 dB | 0.952 |
| 120 / 10 ms | Off | 130 ms | 0.66 dB | 0.869 |

Selected 100 / 15 ms for lower latency than the 120 ms profiles and a smaller level change than either 80 ms profile. The fixture stayed within 1 dB without adding makeup gain. The existing output compressor reacts faster during active pitch processing. Neither measurement guarantees peak containment on arbitrary material.

- **PASS** — Standalone Chromium DSP suite. 12 separate stereo tone renders at ±0.5, ±3 and ±6 stayed within 8 cents of target, duration and onset checks passed, and zero pitch with flat EQ was sample-exact. All 28 mixed-signal renders passed RMS, peak and minimum 20 ms power checks.
- **PASS** — Real-time generated oscillator through the audio engine. Observed intermediate steps from −6 to +6, rapid reversal with bass boost and reverb, settling at +3.2, and cancellation during a glide with dry bypass and worklet detachment.
- **PASS** — TypeScript, 138 unit tests, development and developer cloud builds, isolated public fixture build and test ZIP, loopback proxy health.
- **NOT RUN** — Subjective music listening, full Chrome extension capture, sustained CPU stress, YouTube and Spotify on this build. The managed browser disallows unpacked extensions. The standalone suite runs the DSP on localhost.

## Live mixer integration · 0.1.2

- Automated checks passed for TypeScript, 138 tests, the local server health endpoint and development, developer cloud and public fixture builds. The test package uses an example API origin and is for QA only.
- Chromium layout checks on localhost with simulated extension APIs loaded both fonts and exercised Listen, Effects, Lyrics and Presets at 320, 375 and 440 px. No horizontal page overflow or clipped buttons or headings were detected.
- The browser policy blocked loading an unpacked extension. Real capture, provider playback, ads, live Gemini and subjective listening remain unverified on this combined build. Earlier results below refer to previous builds.
- Manual check — apply Underwater and pitch on Listen, confirm the controls on Effects, then skip to the next song. Verify neutral audio, cleared effect chips and reset controls. Check ad breaks, pause, seek, panel reopen and saved preset recall.

# Live Mix UX refinement (December 14, 2026)

Tested in an isolated Linux environment with Node 24.24.0 (outside the recommended Node 20/22 range) and Chromium 158 headless shell.

- Dependency install, local/developer cloud/public-fixture builds, TypeScript, and **132 Vitest tests in 15 files passed**, including five worker tests verifying manual preview, acknowledged edit sequencing, and preserved dry comparison for other callers.
- Public fixture packaging passed, now 21 audited files including the locally licensed IBM Plex Sans WOFF2. No additional destinations or permissions; native select arrow replaces the blocked data URI.
- Local proxy health returned HTTP 200 with AI disabled via `node --import tsx server/src/local.ts` (the tsx CLI IPC pipe was unavailable in the sandbox).
- Chromium rendered the actual built side panel with mocked Chrome APIs. Pitch and Reverb were visible on Listen, each had one control instance, manual messages requested live preview, values survived navigation, and EQ was one tap away. Five widths (320, 350, 375, 440, 500 px) fit with fixed navigation. Captured and visually inspected 375/440 px screenshots.
- The real Chrome extension smoke suite could not execute because this environment's headless shell does not expose `Extensions.loadUnpacked`. Browser test assertions for actual pitch/reverb edits and dry/live switching have been added to the existing harness. Real tab capture, audio output, subjective listening, Gemini live provider calls and production deployment remain unverified for this refinement. Run the suite using a full Chrome install before release.

# Public infrastructure verification

December 10, 2026, Windows, Node 22 and Chrome 159.

- Passed local, shared cloud and public-fixture builds. A live unpacked Chrome profile kept the same extension ID, anonymous installation ID and lyric preference when `dist-cloud` changed from full to Store. The rebuilt Store manifest and files lacked the full-build worklets and provider permissions.
- The audited public test ZIP contained exactly 20 files and used a reserved QA API domain. Actual public configuration and submission remain operator work.
- TypeScript and Vitest passed. HTTP tests verified versioned Store text and voice, strict origins and shapes, removal of demo access, rejection of full requests and unsupported model actions, disabled AI, and closed behavior on Redis failure. A six-second Opus WebM fixture passed the hosted duration validator.
- Local Redis 6 executed the production Lua. All four quota dimensions, namespace separation, expiration, and exactly five admissions under 40 concurrent attempts with a limit of five passed. Live Upstash REST billing and the actual provider integration were not exercised.
- Live Gemini text and microphone passed through the loopback proxy in Chrome, using synthetic speech. The Store Chrome waveform, Original/Modified, reverb, capture, settings, and layout passed. The placeholder retained 4.5:1 contrast in both focus states and an empty prompt stayed unsubmitted.
- Live LRCLIB supplied multiple synchronized results for Rick Astley, Jonathan Coulton, Linkin Park and a-ha. Chrome switched an alternate Rick Astley result, followed seeks, and preserved the selection on reopen using generated timing media with real provider data. A separate real YouTube smoke test on Kevin MacLeod’s authorized music passed signal capture, Dreamy, continuity, panel reopen and Stop. The two YouTube lyrics tracks did not reach capture.
- Hosted developer/public deployment changes, Upstash quota billing, macOS, and subjective hardware checks were not run.

Run the recording regression with `MOODSHIFT_RECORDING_TEST=1` and `node tests/chrome-smoke.mjs`. To check the Lua against an installed local Redis, export `quotaScript` from `server/src/rate-limit.ts` to a temporary `.lua` file and run `python tests/redis-quota.integration.py <file>`. The test spawns its own disposable loopback Redis process.

# UI refinement verification

December 10, 2026. Windows, Node 22 and isolated Chrome 158, using the unpacked Store build.

| Check | Observed result |
| --- | --- |
| Install, type check, Vitest, development and production | Passed. 123 tests across 14 files. |
| Panel and spectrum | Real captured signal changed the meter and silence cleared it. Old pin preferences loaded without errors. Now Applied still opens the controls. The four pages fit at 320, 360, 375, 400 and 500 px, including titles with features and long unbroken strings. Settings, editor, microphone and Stop controls opened and rendered in Chrome. |
| Audio | Original matched the raw waveform with each of ten effects and all ten together. Modified restored the configured mix and reverb tail. Stereo pitch, EQ, pause, source switching, settings persistence, and capture behind a closed panel passed. |
| Live lyrics and chords | Real YouTube recordings of “Code Monkey” and “Never Gonna Give You Up” returned synchronized LRCLIB lyrics. Pause, seek, rate, offset, panel reopen and same-tab changes passed. A retry on the Rick Astley recording recovered after a full YouTube refresh on the original capture. The first Code Monkey refresh timed out during pre-roll. Local estimates and diagrams rendered on a separate real YouTube capture. |
| Store bundle | Passed. ZIP matches the clean production build. Twenty files, root manifest and third-party notices. Store first-render Chords content is local. No Songle or stem executables, references, permissions or credentials in the package. |
| Live Gemini on loopback | Passed from the unpacked development extension. Typed and Chrome-recorded synthetic commands each reached Gemini and changed the live pitch. Voice preserved the other DSP settings. A first recording was mistranscribed and a relative text request was interpreted as an absolute value. The passing checks used a clearer 48 kHz recording and an explicit absolute target for text. |
| Production API | The configured alias returned HTTP 200 with Controls 2 and Voice 1, with no Store marker. The Store loopback health endpoint returned contract 2. Hosted Store text and voice need an authorized dedicated deployment and the assigned extension origin. |
| Manual listening and hardware | Headphone listening, hardware microphone, macOS and Store submission were not run. |

# UI redesign verification

December 10, 2026. These results cover the redesigned Chrome Store branch on Windows and Chrome 158. Earlier release verification follows below.

| Check | Result |
| --- | --- |
| Dependency install, development and production builds, TypeScript and Vitest | PASS (automated). 122 unit tests passed. |
| Production Chrome redesign harness | PASS (automated). Live tab capture, A/B, real meter, category resets, chip values and focus, migration, pin writes, and four pages at 320, 360, 375, 400 and 500 pixels. Domain Expansion, voice and the settings dialog opened successfully. |
| Combined Chrome regression | PASS (automated). Stereo pitch, EQ response, reverb tails, current controls, offline presets, restart persistence, sound preferences and uninterrupted capture across panel closure and navigation. Text and voice UI transport used simulated Gemini responses and a fake Chrome microphone. |
| YouTube, LRCLIB and local chords | PASS (automated). Real YouTube capture and latency-aware lyrics, seek, rate, and same-tab navigation. Local chords and both diagrams displayed on YouTube. C major was detected from a captured local test signal. |
| Gemini release proxy | PASS (automated). Live text and synthetic WebM voice requests through the loopback proxy both returned HTTP 200 and a validated pitch change. |
| Production package | PASS (automated). 20 files, root manifest and licenses, two approved HTTPS hosts, package matches the production build. Reference PDF, removed providers, source tools and local credentials are absent from the package. |
| Store-provisioned Gemini, hardware microphone, macOS, and subjective listening | NOT RUN for this redesign. The production API onboarding and policy work remains documented in the Store checklist. |

The Listen and Tone screenshots were compared against the provided reference. The live fixture supplies its own values and meter. The darker reference palette and four fixed navigation destinations are also applied to Lyrics, Presets and the secondary windows. The header menu keeps Settings and Stop available. Tone retains the collapsible six-band editor.

To repeat the layout and screenshot checks, set MOODSHIFT_REDESIGN_TEST=1, choose the built folder with MOODSHIFT_EXTENSION_PATH, and optionally set MOODSHIFT_SCREENSHOT_DIR. Run node tests/chrome-smoke.mjs with Chrome installed.


# MoodShift Chrome release verification

Tested December 9, 2026 on Windows with Node 22.20.0 and Chrome 158.0.8127.108.

## Build, dependency and package checks

| Check | Result | Observed |
| --- | --- | --- |
| `npm install` and lockfile regeneration | PASS (automated) | Install completed. Lockfile-only regeneration left the npm lockfile unchanged. |
| `npm run typecheck` and `npm test` | PASS (automated) | 122 tests passed in 14 files. Includes settings clamping, stale edits, unsupported requests, local chord estimates/diagrams, and legacy preset and Home preference reads. |
| `npm run build:extension` and production build | PASS (automated) | Both bundles built; production uses the configured HTTPS Vercel origin. |
| `npm audit` | PASS (automated) | npm reported zero advisories for the audited lockfile. |
| Production ZIP | PASS (automated) | 20 files matched the clean build byte for byte. Root manifest and notices present. Checked exact hosts and scanned packaged executables for retired service references, localhost, and configured credential values without printing credentials. |
| Local Express proxy `/health` | PASS (automated) | The release app returned HTTP 200 and `X-MoodShift-Release: 1` on loopback. |
| Deployed Vercel `/health` | PASS (automated) | HTTP 200 from the configured origin. It advertised Controls 2 and Voice 1. |
| Deployed Vercel release schema and authorization | FAIL | The deployed origin lacks the release marker and still requires private-demo provisioning. Authorized production text/voice against a matching release deployment remain NOT RUN. |

## Browser and provider checks

| Check | Result | Observed |
| --- | --- | --- |
| Unpacked production extension | PASS (automated) | Loaded successfully in isolated Chrome. Exact host permissions, missing authorization feedback, and mocked credential routing verified. |
| Tab capture, A/B, source switching and Stop | PASS (automated) | Measured the real local Chrome tab signal and exercised preset/slider changes, closing and reopening the panel, switching sources, and releasing capture. |
| Real YouTube capture and local chords | PASS (automated) | On the production build, the Kevin MacLeod fixture delivered signal, rendered local estimates and guitar/piano diagrams, accepted Dreamy, kept its playhead and capture active behind a closed panel, and acknowledged Stop. Earlier runs had passages with no stable estimate. Chord accuracy and timing by ear remain NOT RUN. |
| Real YouTube synchronized LRCLIB lyrics | PASS (automated) | On the production build, Code Monkey returned synchronized lyrics and responded to seeks, pause, rate, offset, reopen and same-tab navigation. A later retry timed out in Chrome DevTools Protocol before finishing. |
| Local chords and generic media | PASS (automated) | Identified C major from a captured browser fixture, with Media Session metadata and caption fallback verified separately in the same run. |
| Pitch, EQ, reverb and other effects | PASS (automated) | Measured ±3 semitone stereo output and 100 ms pitch processing delay at 44.1/48 kHz. Verified live EQ/editor changes, reverb tails for all presets, control acknowledgments, A/B, and pitch/EQ/reverb combinations. |
| Text and voice UI, unsupported commands and fault paths | PASS (automated) | Checked structured command application, real Chrome MediaRecorder with a fake device, mic-denial and cancel handling, unsupported isolation without an applied status, and stale requests with mocked Gemini responses. |
| Live Gemini text and voice via release proxy | PASS (automated) | Both returned HTTP 200. Typed text and a synthetic spoken fixture yielded a validated pitch-only change. The live voice validation exercised the proxy with a generated WebM file. |
| Saved state and upgrade fixtures | PASS (automated) | Checked old saved values with unit fixtures. Chrome restart preserved custom EQ, pitch, Home preferences, sound preferences and preset values. Offline recall was acknowledged. |
| Sustained speakers/headphones, hardware microphone, macOS and site compatibility beyond YouTube and generic fixture | NOT RUN | Requires manual hardware and site checks. Spotify audio capture remains unverified. |
| Final Chrome Web Store review | NOT RUN | Publication, privacy disclosures, rights and public Gemini onboarding remain outside these tests. |

The initial all-in-one browser runs exposed test ordering and polling assumptions around Home state, reduced motion, and preset recall after a restart. The combined suite passed after those harness fixes.

## Repeat the browser checks

Use an isolated Chrome profile via the existing runner. Set `MOODSHIFT_CHROME_PATH` when needed.

```powershell
$env:MOODSHIFT_TUNING_TEST = '1'
$env:MOODSHIFT_REVERB_TEST = '1'
$env:MOODSHIFT_COMMAND_TEST = '1'
$env:MOODSHIFT_PRESETS_TEST = '1'
$env:MOODSHIFT_MEMORY_TEST = '1'
node tests/chrome-smoke.mjs
```

In a fresh terminal, use `MOODSHIFT_CLOUD_BUILD_TEST=1` to load `extension/dist-cloud`. Use `MOODSHIFT_YOUTUBE_TEST=1` and `MOODSHIFT_CHORDS_TEST=1` for real YouTube capture and local diagrams. Use `MOODSHIFT_LYRICS_TEST=1` for the live synchronized lyrics test. Use authorized media and allow network access for external checks.

## Manual acceptance — NOT RUN

1. Load the production folder in Chrome. Play authorized audio on YouTube and click the toolbar icon on that tab. Confirm one audible output. Apply a local preset while Gemini is unavailable.
2. Close/reopen the side panel and switch focus. Confirm sound remains uninterrupted. Switch to a second source and Stop. Listen for restoration of direct playback.
3. Try pitch at ±3 and zero, EQ, filters, echo, distortion, each reverb preset, and combined effects. Check A/B and Reset. Confirm Slowed + Reverb restores the supported YouTube player’s prior rate and leaves other sites playing.
4. Try relative text and spoken commands against an authorized release API. Verify preserved fields, an explicit unsupported isolation response and a recoverable offline error.
5. Check lyric alignment after pause, seeks and speed changes. Compare local chord estimates and diagram changes with audible transitions on YouTube and another playing tab, with and without active pitch shift.
6. Save and restore presets and check personalized settings after reinstall or upgrade of a test profile. Repeat on macOS and perform a sustained speaker or headphone listening run.

See [CHROME_STORE_CHECKLIST.md](CHROME_STORE_CHECKLIST.md) before submission.

## musicmonkey landing page | 2026-12-19

- Local Chrome via Playwright at 127.0.0.1:4189 passed at 1536×1024, 1280×720, 768×900, 390×844 and 320×660. The three dialogs opened and closed. The generated demo played, displayed a changing waveform, accepted each effect and paused. No page errors or console warnings appeared.
- Visual review against the 1536×1024 concept confirmed the two-column layout, lavender palette, overlapping player, CTA and footer. Corrected an extra headline wrap. Kept the existing icon and specified the selected tab in the copy.
- npm install, development, production and offline builds, typecheck, 138 unit tests and local proxy health (200) passed. Chrome 159 Store and command fixtures passed outside the sandbox after a browser connection timeout inside it. Coverage included local capture, DSP, seek, settings, panel closure, stale edits, simulated microphone and mocked Gemini.
- No live provider calls, subjective listening, external link access checks or hosted deployment tests.

## musicmonkey rebrand and offline 1.0.1 | 2026-12-19

- New user-provided logo and icon sizes 16, 32, 48 and 128, extension name, landing icon, Store listing artwork and privacy copy verified. The 19-file offline candidate contains the musicmonkey 1.0.1 manifest and new icons. Existing API headers and storage identifiers remain compatible.
- npm install (offline cache), development, production and offline builds, package audit, TypeScript, all 138 Vitest tests, and local proxy health (HTTP 200) passed.
- Chrome 159 Store and command fixture suites passed, including capture, effects, tab switching, settings, track reset, local chords, mocked Gemini and simulated microphone. Live provider calls, macOS and subjective listening were not run.

## musicmonkey 1.0.3 release preparation | 2026-12-22

- `npm install`, development, cloud production and Store builds, typecheck, 141 unit tests (18 files), npm advisory audit (zero reported), and deterministic Store package validation passed. The reproduced ZIP matches the existing 1.0.3 candidate exactly.
- Windows Chrome 159 fixture tests passed for Store capture, track resets, stale effects, viewport scrolling, tab switching, Stop, stereo pitch sweep, EQ response, reverb presets, panel reopen and offline preset restart. Separate development commands/microphone (fake device and mocked Gemini) and cloud capture/routing fixture runs passed. Browser startup and two initial restart harness ordering errors were resolved on retry.
- The exact extracted 1.0.3 ZIP passed unpacked installation and Chrome's Extensions page Reload, fresh capture and Stop. Initial Reload disabled the temporary unpacked extension until Developer mode was enabled in the clean test profile.
- Five genuine Store screenshots and two promo tiles generated; local desktop/tablet/mobile landing checks, demo playback and local privacy/support/install/license routes passed.
- Loopback and configured Vercel proxy health passed. Live LRCLIB ranking, recording selection, seek timing and reopen persistence passed with a generated timing source. Public landing, privacy, support and install returned HTTPS 200, but the public homepage and privacy still mentioned Chords and the policy did not identify 1.0.3. Live Gemini inference was not run.
- Subjective listening, extended CPU/memory and hardware, macOS and Store distribution acceptance remain pending. See the detailed [production report](chrome-store-release/testing/production-test-report.md) and [submission walkthrough](chrome-store-release/submission-checklist.md).

## musicmonkey 1.0.7 store snapshot

The 19 ZIP entries matched the unpacked files in chrome-store-release/1.0.7/extension. All six scripts passed syntax checks. A Chromium fixture using simulated extension APIs and synthetic audio passed centered header checks at 280, 320, 380 and 460 px, navigation, settings, pitch activation, bass, reverb, Original/Live mix state preservation, end session and reconnect. Native tab capture, external media and listening quality remain unverified.

Separate repository checks passed under Node 24.22.3 (above the declared Node 20/22 range). Local, production (using the example HTTPS endpoint) and store builds, typecheck, 145 unit tests and local proxy health passed. The proxy reported AI unconfigured. These builds do not reproduce the 1.0.7 snapshot.
