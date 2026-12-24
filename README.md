# musicmonkey

Kartikey and Aayushman co-founded musicmonkey. The extension applies live audio effects to the Chrome tab you select. Click its toolbar icon on a playing tab to start capture and open the side panel. The audio keeps playing when the panel closes or you switch tabs. Click the icon on another playing tab to change sources, or choose **Settings → End session** to restore normal playback.

## Chrome Web Store 1.0 · local audio

Use the [release checklist and download](CHROME_STORE_CHECKLIST.md). Run `npm run build:extension:store` followed by `npm run package:extension:store` for the Store package. The Store commands stage and verify the approved 1.0.7 snapshot with Listen, Effects and Presets. The TypeScript development and cloud builds support separate online features.

## Install and build the connected development edition

Use Chrome 116+ on Windows or macOS and Node.js 22.

1. Run `npm install` at the repository root. Run `npm run build:extension` for development.
2. To use Gemini locally, copy `server/.env.example` to `server/.env`, set `GEMINI_API_KEY` there, and run `npm run dev:server` in a separate terminal. Set `GEMINI_MODEL` if needed. The proxy listens on `127.0.0.1:8787`. Presets and manual controls work independently of Gemini.
3. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose `extension/dist`.
4. Play authorized music on YouTube, click musicmonkey on that tab, then try **Dreamy**, a Gemini command, **Original / Modified**, and **Stop**.

Use the shared developer cloud build for branch switching. The connected `dist-public` target is excluded from the Store release. [Vercel build and packaging guide](docs/DEPLOY_VERCEL.md)

## One mix per track

musicmonkey clears live effects, pitch, EQ and playback slowdown when playback ends or a different track, video or ad is detected. The panel shows **Playback changed. Effects reset.** Pausing, seeking and switching browser focus preserve the mix. Saved presets stay available. Track and ad detection depends on the player exposing the transition.

The mixer uses locally packaged Space Grotesk for headings and DM Sans for controls. Both fonts work offline.

## Side panel navigation

- **Listen** starts with live Pitch and Reverb controls, a direct Equalizer shortcut, one-tap moods, Gemini commands, active effects and a playback preview. Choose **Original** to compare the dry capture or **Live mix** to hear the processed sound. Changing a manual effect returns to Live mix automatically. Stop is available in the header.
- **Effects** organizes EQ and tone, reverb and echo, pitch, and texture controls. The same pitch and reverb controls move between Listen and Effects, retaining their live values. Saving the mix is optional and is only offered in Presets.
- **Lyrics** includes synchronized lyrics. Developer builds also include a **Chords** view for locally estimated chords and instrument diagrams.
- **Presets** contains built-in moods and saved configurations. Select a preset to apply it or manage its name, settings and description.
- The header menu opens **Settings**, with **Stop processing** and Sound Preferences.

## Audio controls

- **Pitch Control** uses the packaged Signalsmith Stretch worklet and changes pitch by up to ±6 semitones in 0.1-semitone steps. Zero takes the dry path. While dragging across zero, the slider stays on the processed path until release. The stereo pitch processor uses a 100 ms analysis window and a 15 ms interval, adding about 115 ms of latency. It shifts the full mix without vocal formant correction, so larger shifts can change the character of voices.
- **Equalizer** has six bands, built-in and custom EQ presets, and a detailed **Domain Expansion** graph for custom frequency, gain, and bandwidth points.
- **Reverb** includes Dreamy Reverb, Concert Hall, and Slowed + Reverb, with amount and duration controls. Slowed + Reverb can change supported YouTube watch playback to 85% of the previous speed and restores it when disabled or when you stop capture. [Reverb guide](docs/REVERB_AUDIO_EFFECTS.md)
- **Audio Controls** includes bass, treble, high-pass and low-pass filters, echo, distortion, and gain. **Original** bypasses all effects and restores the player’s original speed. **Modified** restores the configured mix.
- **My Presets** saves audio, tuning, reverb, and monitoring settings locally. Saved presets and lyric preferences remain usable on upgrade.

## Text, voice, and preferences

Try “Lower pitch by two semitones and add Concert Hall reverb.” Gemini returns validated settings changes. **Applied ✓** follows an acknowledgment from the audio engine. Requests for vocal or instrument isolation show an unsupported message.

Open the microphone button or use **Ctrl+Shift+Y** to open the separate voice tab. Choose **Listen**, grant Chrome microphone permission, then **Send command** or wait for the eight-second limit. Cancel discards an unsent recording. A voice request sends the microphone recording through the musicmonkey backend to Gemini. Captured tab audio is processed locally.

Sound Preferences saves notes locally. Enable **Use remembered sound preferences** to send up to four relevant notes with typed Gemini commands. Text and voice requests also include current effect and display settings, relevant preset names and coarse audio measurements.

## Lyrics and locally estimated chords

In connected builds, opening **Lyrics** looks up title and artist with LRCLIB and uses available playback clocks to follow the song. You can correct the search, change the Lyric offset, and use page captions when available. Playback and latency compensation account for pause, seeks, player rate, and the active pitch stage. LRCLIB is available in connected builds. See the [release checklist](CHROME_STORE_CHECKLIST.md) for provider and release requirements.

In development builds, open **Lyrics → Chords** while a captured tab plays. **Locally estimated chords** shows recent major and minor triad estimates and corresponding guitar and piano diagrams. Select a recent estimate to inspect it. Chords follow the captured signal on YouTube and other tabs. Highlighting uses the measured output delay when available. Complex or quiet passages may produce few estimates. YouTube ads pause chord estimates when the player identifies an ad.

musicmonkey supports one Chrome tab at a time. YouTube watch pages have the most complete playback integration. Metadata from YouTube Music, Spotify Web, SoundCloud, and ordinary media pages depends on the site and the browser. Protected playback may limit capture. Spotify audio compatibility is unverified for this release. Standalone apps and system audio are outside the capture scope.

## Troubleshooting

| Symptom | Check |
|---|---|
| Capture is silent | Start or unmute the intended tab, then click musicmonkey on it. Refresh the source after an extension update. Check browser and system audio output. |
| Gemini unavailable | For local use, start the proxy and check the server key, model, and quota. For production, check the release API health, extension origin allowlist and usage limits. |
| Microphone denied | Grant permission from the voice tab and check Chrome and system microphone settings. |
| Audio stops after reloading the extension | Click musicmonkey again on the source tab. Closing only the side panel keeps the session alive. |
| Lyrics or chords missing | Try a song with clear harmony. Verify the lyrics title and artist, correct the offset if needed, and expand Chords while audio plays. |

## Chrome acceptance checks

1. Play authorized YouTube audio and click musicmonkey on that tab. Listen for one audible output. Switch tabs, close the panel, reopen it, and verify capture and effects persist.
2. Apply Dreamy without Gemini. Test sliders, Pitch at ±3 and 0, precise EQ points, each reverb preset, echo and distortion separately, then combine them. Try Original, Modified, and Reset.
3. Try text and microphone commands against the release proxy. Check a relative command preserves other settings, then try “Isolate the vocals.” Verify the unsupported message and unchanged audio. Simulate an API outage and check playback and local controls.
4. Check synchronized lyrics across pause, seek, rate changes and track changes. Check local chord diagrams on YouTube and an ordinary media tab and compare their timing with audible changes with Pitch on and off.
5. Verify preset recall, sound preferences, Home visibility, and upgrades from old saved settings. Stop and confirm normal audio resumes. Repeat source-switch and tab-close checks.
6. Use speakers or wired headphones for a sustained listening check. Repeat on macOS when available. See [TEST_RESULTS.md](TEST_RESULTS.md) for executed checks.

Run `npm run typecheck` and `npm test`. Run `node tests/chrome-smoke.mjs` with an isolated supported Chrome build. Set `MOODSHIFT_CHROME_PATH` if Chrome is installed elsewhere. See the test report for optional suite switches.

## Extension builds

Run these from the repository root. Each command clears only its own output.

| Command | Folder | Availability |
| --- | --- | --- |
| `npm run build:extension:local` | `extension/dist` | Both branches |
| `npm run build:extension:cloud` | `extension/dist-cloud` | Both branches |
| `npm run build:extension:store` | `extension/dist-store` | Store 1.0 release |
| `npm run build:extension:public` | `extension/dist-public` | `chrome-store-release` |

Use the same absolute `dist-cloud` path across branch switches and reload the unpacked extension in Chrome. Set `DEV_API_BASE_URL` for either developer build and `PUBLIC_API_BASE_URL` for the public build. The local build uses the loopback proxy. Legacy `npm run build:extension` runs the local build and `-- --mode production` selects the developer cloud build. [Vercel setup and packaging](docs/DEPLOY_VERCEL.md)

### Pitch quality checks

After building the extension, run `node tests/chrome-smoke.mjs --pitch-only`. Set `MOODSHIFT_CHROME_PATH` to the Chrome executable if outside the default Windows installation. This uses a loopback page and generated audio, requires no account or API key, and does not load the unpacked extension. It checks stereo pitch accuracy, level stability, bypass, retargeting during a glide and return to dry audio. For the full capture suite, use `MOODSHIFT_TUNING_TEST=1` in the environment and omit `--pitch-only`.

For listening checks, use the same passage at matched volume in Original and Live mix. Try ±1, ±3 and ±6 on vocals, cymbals, overlapping chords and deep bass. Listen for flutter on sustained notes, smeared attacks and dropouts. Sweep through zero, release at zero and confirm the original pitch returns. Repeat with bass and reverb enabled, and skip tracks to verify reset.
