# Store 1.0.4 verification · December 22, 2026

Windows, Chrome 159.0.8154.113 and Node 22.20.0 on `release/store-1.0.2`. Tests used the current working tree. [Final ZIP](../musicmonkey-1.0.4.zip) · [Previous candidate](../backups/1.0.3/musicmonkey-1.0.3.zip)

## Builds and archive

| Check | Observed result |
|---|---|
| Install and audit | PASS · `npm install --no-audit` up to date. Separate `npm audit --json` reported 0 vulnerabilities in the dependency inventory. |
| TypeScript and Vitest | PASS · `npm run typecheck` and `npm test`, 145 tests in 18 files. Four new cases cover hidden tracks, retained results, stale responses and aborted work. |
| esbuild | PASS · `npm run build:extension:local`, `npm run build:extension:cloud`, `npm run build:extension:store`. The first two use loopback and configured HTTPS respectively. |
| Packaging | PASS · `npm run package:extension:store` validated permissions, CSP, URL allowlist, local WASM and sensitive/development strings. ZIP integrity passed. All 19 entries matched the Store build byte-for-byte. |
| Version | 1.0.4 follows local 1.0.3. Only manifest.json, sidepanel.html and sidepanel.js changed in the package. Confirm dashboard upload history before submission. |
| Size and SHA-256 | 214,889 bytes · `0cc6bb626426fde0573629cc8627c60b0a064436289583286e71d9fd06c8fbeb` |

Root manifest, five JS bundles, three HTML files, two stylesheets, Signalsmith processor with inline WASM, two fonts, four icons and THIRD_PARTY_LICENSES.txt. MV3, Chrome 116+, six API permissions and only `https://lrclib.net/*`. The Store build excludes provider commands, voice, chords, backend code, landing files, screenshots, banners, credentials, source trees, Git and tests.

## Browser fixtures

| Check | Observed result |
|---|---|
| Unpacked installation | PASS · isolated Chrome loaded the extracted candidate. Measured real tab signal, track reset, pause/seek, revision rejection, source switching, tab-close cleanup and Stop. |
| Lyrics privacy | PASS · the normal Store smoke intercepts panel-to-worker messages for a generated player. No lookup on Listen or after immediately leaving Lyrics. Repeated opening of the same resolved track generated no duplicate request. The next track in Lyrics triggered a lookup. Leaving canceled its ID, a late reply was ignored, switching tracks on Presets sent no request, and reopening searched for the new song. Listen retained the synchronized line for the loaded track. |
| Panel | PASS · four pages, keyboard navigation, scroll restoration and layouts at 320×480, 512×822, 512×1040, 375×540 and 375×834. |
| Restart and reload | PASS · saved Dreamy preset and Original monitor restored offline after Chrome restart. A fresh capture was neutral. With Developer mode enabled, Extensions page Reload terminated the prior worker, re-enabled the package and allowed fresh capture and Stop. |
| Pitch and EQ | PASS · 12 stereo renders, 44.1 and 48 kHz, pitch delay about 115 ms, measured peaks 0.802 and 0.893. Sweep from −6 to +6 semitones returned to bypass. Maximum rendered EQ error below 0.002 dB for these fixtures. |
| Reverb | PASS · generated wet tails for all presets, pause measured input 0 and output 0.02436. Original, pause/resume, panel reopening, disable and Stop succeeded. |
| Store captures | PASS · real Amber Drift playback, Bass Boost in the EQ editor, −2 semitones, 33% reverb, 240 ms echo at 18% mix and a saved Late night mix. Reviewed the five 1280×800 campaign exports and contact sheet. |
| Development | PASS · mocked Gemini failure/unsupported/stale cases, simulated microphone and denial, Media Session data, captions, local C major, panel-close continuity and preset restoration. |
| Cloud build | PASS · verified HTTPS host and mocked command routing, stale/failure feedback, tab changes and Stop. |
| Landing | PASS · local Chrome CDP at 1440×900, 768×1024, 390×844 and 320×640, local assets, metadata, information pages, playback, spinning vinyl, four sliders, Live mix, preset, product preview, mute and pause. Final local run measured 462 ms navigation load, 1,324,648 resource bytes and zero audio downloads before play. These are local observations. |

## Providers and hosted site

- **Live LRCLIB passed.** Chrome used a generated 440 Hz source with sample recording metadata. The initial run attempted playback before the audio element loaded. A readiness wait fixed the test. The retry and strengthened cache check passed on the extracted ZIP. Listen left the worker’s last lookup timestamp unchanged after recognition. Opening Lyrics populated the cache. Recording ranking, alternate selection, synchronized highlights after seeks to 24 and 60 seconds and restoration on reopening Lyrics all passed. Reopening the panel started on Listen. Returning to Lyrics reused the cached selection without advancing the lookup timestamp.
- **Local proxy health passed.** Chrome received `ok: true` at the loopback health endpoint. Cloud transport used a mock. Live Gemini inference was outside this Store run.
- **Public site mismatch.** HTTPS returned 200 for home, privacy, support and install. Home and privacy still referenced Chords and omitted LRCLIB. The hosted policy lacked 1.0.4. The corrected site is local pending owner deployment.

## Manual acceptance remaining

1. Listen on Windows and macOS with authorized music, headphones and speakers. Check volume transitions, clipping, pitch/lyric timing by ear, supported speed restoration, ads, protected players and embedded media.
2. Check Chrome 116, hardware changes, sleep/wake and two-hour CPU/memory behavior with capture active, panel closed and the offscreen document idle. No long-duration measurements were made.
3. Test Store-channel installation, update migration and uninstall after private approval. Test keyboard-only use and screen readers, physical mobile landing layouts and non-Chromium browsers.
4. After owner deployment verify the public email, all routes, social preview and legal disclosures. The provider test establishes functionality only. Rights and provider data handling need owner confirmation.

## Reproduction

Run the build and packaging commands above. Extract the ZIP and set `MOODSHIFT_EXTENSION_PATH` to the extracted folder. Run `npm run test:store` in separate clean shells for these options, each set to `1`.

- `MOODSHIFT_UI_TEST` and `MOODSHIFT_RECORDING_TEST` for layouts and live lookup
- `MUSICMONKEY_STORE_RELOAD_TEST` for Chrome’s Reload control
- `MUSICMONKEY_STORE_RESTART_TEST` and `MOODSHIFT_PRESETS_TEST` for preset persistence
- `MOODSHIFT_REVERB_TEST` for generated reverb fixtures

Run `node tests/chrome-smoke.mjs --store --pitch-only` against the Store build. Run `node --import tsx chrome-store-release/assets/source/render-and-test.mjs --landing-only --proxy-health` with loopback port 8787 free. See [artwork regeneration](../assets/README.md) for capture steps.
