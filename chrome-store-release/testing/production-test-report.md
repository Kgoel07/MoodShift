# Store 1.0.7 verification · December 24, 2026

Windows, Chrome 159.0.8154.113, Node 22.20.0. [Approved ZIP](../1.0.7/musicmonkey-1.0.7.zip) · [Earlier candidate](../musicmonkey-1.0.4.zip)

| Check | Observed result |
|---|---|
| Install, typecheck, tests | Passed. npm install, TypeScript, 145 tests in 18 files. The unit suite covers the TypeScript project, including connected features. |
| Audit | npm audit reported zero vulnerabilities across 180 dependencies after retrying outside the sandbox following a DNS failure. |
| Builds | Local and cloud esbuild passed. Store staging and production packaging verified the approved archive. |
| Archive | 199,781 bytes, SHA-256 `02209ce6ce1b11eefeb40dfec9b3f21195a311f1a62a98c7f43e8fdfbaac6026`. All 19 files matched after staging. Root manifest, six API permissions, no host permissions, local WASM, no external executable code. |
| Chrome | Extracted ZIP loaded in isolated Chrome. Real tab signal, source changes, stale sessions, tab closure, Settings → End session, reload and reconnect passed. |
| Panel | Three tabs, keyboard navigation and five viewport sizes passed. Original retained the mix and Live mix restored it. No lyrics UI, host access or external panel resources observed. |
| Audio | Pitch sweep from −6 to +6, bypass and EQ renders at 44.1 and 48 kHz passed. Maximum rendered EQ error 0.001214 dB. Reverb presets, wet tails, pause, panel reopening and disabling passed. Echo time and mix adjustments were acknowledged at 240 ms and 18%. |
| Presets | Saved Dreamy and Original restored offline after Chrome restart. |
| Artwork | Real Amber Drift captures for Listen, Pitch, Space and Presets. Standalone EQ retained. |
| Landing | Local Chrome checks passed at 1440×900, 768×1024, 390×844 and 320×640. Demo playback, vinyl animation, sliders, preset, preview switching, mute, pause, deferred audio and information pages passed. Loopback health passed. |

Initial archive comparison found checkout line endings. The first Chrome attempt lacked an extracted directory. Staging now checks normalized text and preserves original archive bytes. The validator recognizes the schema.org metadata identifier. Reruns passed. Store lyrics lookup, synchronization and recording tests are inapplicable to the approved three-tab runtime. No live Gemini inference or commercial media was used.

## Homepage and artwork refresh

Chrome 159 verified the headline, founder credit, header spacing and responsive layout at 1440×900, 1024×768, 900×700, 768×1024, 601×800, 390×844 and 320×640. The initial 768 px layout overlapped the record. The smaller headline and narrow-screen header passed the rerun. Local demo playback, vinyl animation, sliders, presets, preview switching, mute, pause and information pages passed. All eight Store graphics passed RGB PNG and dimension checks. The new overview matches the website preview. The approved extension ZIP retains the checksum above.

## Manual acceptance remaining

1. Listen on Windows and macOS with authorized music, headphones and speakers. Check volume transitions, clipping, pitch timing, speed restoration, ads, protected players and embedded media.
2. Check Chrome 116, hardware changes, sleep/wake and two-hour CPU/memory behavior with capture active, panel closed and the offscreen document idle. No long-duration measurements were made.
3. Test Store-channel installation, update migration and uninstall after approval. Test keyboard-only use and screen readers, physical mobile landing layouts and non-Chromium browsers.
4. Confirm publisher contact, live policy and domain. Verify the dashboard version before upload.

## Reproduction

Run the [release commands](../../CHROME_STORE_CHECKLIST.md), extract the ZIP and set `MOODSHIFT_EXTENSION_PATH` to the extracted folder. Run `npm run test:store` with `MOODSHIFT_UI_TEST` and `MUSICMONKEY_STORE_RELOAD_TEST` set to 1. In a separate run set `MUSICMONKEY_STORE_RESTART_TEST`, `MOODSHIFT_PRESETS_TEST` and `MOODSHIFT_REVERB_TEST` to 1. Run `node tests/chrome-smoke.mjs --store --pitch-only` and `node --import tsx chrome-store-release/assets/source/render-and-test.mjs --landing-only --proxy-health`. Use `--live` to check the production domain.
