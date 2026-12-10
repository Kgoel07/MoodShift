# MoodShift

MoodShift applies live audio effects to the Chrome tab you select. Click its toolbar icon on a playing tab to start capture and open the side panel. The audio keeps playing when the panel closes or you switch tabs. Click the icon on another playing tab to change sources, or click **Stop** to restore normal playback.

## Install and build

Use Chrome 116+ on Windows or macOS and Node.js 22.

1. Run `npm install` at the repository root. Run `npm run build:extension` for development.
2. To use Gemini locally, copy `server/.env.example` to `server/.env`, set `GEMINI_API_KEY` there, and run `npm run dev:server` in a separate terminal. Set `GEMINI_MODEL` if needed. The proxy listens on `127.0.0.1:8787`. Presets and manual controls work independently of Gemini.
3. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose `extension/dist`.
4. Play authorized music on YouTube, click MoodShift on that tab, then try **Dreamy**, a Gemini command, **Original / Modified**, and **Stop**.

For a production build, copy `extension/.env.example` to `extension/.env.local` if needed, set `API_BASE_URL` to the existing Vercel HTTPS origin, and run:

```powershell
npm run build:extension -- --mode production
Compress-Archive -Path extension/dist-cloud/* -DestinationPath extension/moodshift-chrome-store.zip -Force
```

Load `extension/dist-cloud` for an unpacked production test. On macOS, run `(cd extension/dist-cloud && zip -r ../moodshift-chrome-store.zip .)` with a fresh archive path. The ZIP must contain `manifest.json` and `THIRD_PARTY_LICENSES.txt` at its root. Use a fresh `--outdir` inside the project when a previous build folder contains extra files. Output folders and ZIPs are generated and ignored by Git.

The production extension connects over HTTPS to Vercel for Gemini. The existing deployment requires operator-provisioned access. The updated release API advertises `X-MoodShift-Release: 1` on `/health`. See [Vercel setup](docs/DEPLOY_VERCEL.md) and the [Chrome Web Store checklist](CHROME_STORE_CHECKLIST.md) for release blockers.

## Side panel navigation

- **Listen** shows the live input meter, four moods, the Gemini command card, Now Applied and a playback preview. Select an effect chip to adjust it. Use **A / B** in the header to compare Original and Modified.
- **Shape** contains Tone, Space, Pitch and Grit. Reset one category at a time, pin live controls to Listen, or open Presets to save the complete mix. Existing pinned effect choices carry over from the previous Home layout.
- **Lyrics** includes synchronized lyrics and a **Chords** view for locally estimated chords and instrument diagrams.
- **Presets** contains built-in moods and saved configurations. Select a preset to apply it or manage its name, settings and description.
- The header menu opens **Settings**, with **Stop processing** and Sound Preferences.

## Audio controls

- **Pitch Control** uses the packaged Signalsmith Stretch worklet and changes pitch by up to ±6 semitones in 0.1-semitone steps. Zero takes the dry path.
- **Equalizer** has six bands, built-in and custom EQ presets, and a detailed **Domain Expansion** graph for custom frequency, gain, and bandwidth points.
- **Reverb** includes Dreamy Reverb, Concert Hall, and Slowed + Reverb, with amount and duration controls. Slowed + Reverb can change supported YouTube watch playback to 85% of the previous speed and restores it when disabled or when you stop capture. [Reverb guide](docs/REVERB_AUDIO_EFFECTS.md)
- **Audio Controls** includes bass, treble, high-pass and low-pass filters, echo, distortion, and gain. **Original** bypasses these controls. Pitch, EQ, and Reverb are shared across Original and Modified. Disable all three for a dry comparison.
- **My Presets** saves audio, tuning, reverb, and monitoring settings locally. **Pin to Listen** lets you keep selected effect controls on Listen. Existing records keep their supported settings on upgrade.

## Text, voice, and preferences

Try “Lower pitch by two semitones and add Concert Hall reverb.” Gemini returns validated settings changes. **Applied ✓** follows an acknowledgment from the audio engine. Requests for vocal or instrument isolation show an unsupported message.

Open the microphone button or use **Ctrl+Shift+Y** to open the separate voice tab. Choose **Listen**, grant Chrome microphone permission, then **Send command** or wait for the eight-second limit. Cancel discards an unsent recording. A voice request sends the microphone recording through the MoodShift backend to Gemini. Captured tab audio is processed locally.

Sound Preferences saves notes locally. Enable **Use remembered sound preferences** to send up to four relevant notes with typed Gemini commands. Text and voice requests also include current effect and display settings, relevant preset names and coarse audio measurements.

## Lyrics and locally estimated chords

**Lyrics** looks up title and artist with LRCLIB and uses available playback clocks to follow the song. You can correct the search, change the Lyric offset, and use page captions when available. Playback and latency compensation account for pause, seeks, player rate, and the active pitch stage. LRCLIB remains part of this release. See the [lyrics copyright considerations](CHROME_STORE_CHECKLIST.md#rights-and-provider-terms).

Open **Lyrics → Chords** while a captured tab plays. **Locally estimated chords** shows recent major and minor triad estimates and corresponding guitar and piano diagrams. Select a recent estimate to inspect it. Chords follow the captured signal on YouTube and other tabs. Highlighting uses the measured output delay when available. Complex or quiet passages may produce few estimates. YouTube ads pause chord estimates when the player identifies an ad.

MoodShift supports one Chrome tab at a time. YouTube watch pages have the most complete playback integration. Metadata from YouTube Music, Spotify Web, SoundCloud, and ordinary media pages depends on the site and the browser. Protected playback may limit capture. Spotify audio compatibility is unverified for this release. Standalone apps and system audio are outside the capture scope.

## Troubleshooting

| Symptom | Check |
|---|---|
| Capture is silent | Start or unmute the intended tab, then click MoodShift on it. Refresh the source after an extension update. Check browser and system audio output. |
| Gemini unavailable | For local use, start the proxy and check the server key, model, and quota. For production, check the release API health, extension origin allowlist and demo authorization. |
| Microphone denied | Grant permission from the voice tab and check Chrome and system microphone settings. |
| Audio stops after reloading the extension | Click MoodShift again on the source tab. Closing only the side panel keeps the session alive. |
| Lyrics or chords missing | Try a song with clear harmony. Verify the lyrics title and artist, correct the offset if needed, and expand Chords while audio plays. |

## Chrome acceptance checks

1. Play authorized YouTube audio and click MoodShift on that tab. Listen for one audible output. Switch tabs, close the panel, reopen it, and verify capture and effects persist.
2. Apply Dreamy without Gemini. Test sliders, Pitch at ±3 and 0, precise EQ points, each reverb preset, echo and distortion separately, then combine them. Try Original, Modified, and Reset.
3. Try text and microphone commands against the release proxy. Check a relative command preserves other settings, then try “Isolate the vocals.” Verify the unsupported message and unchanged audio. Simulate an API outage and check playback and local controls.
4. Check synchronized lyrics across pause, seek, rate changes and track changes. Check local chord diagrams on YouTube and an ordinary media tab and compare their timing with audible changes with Pitch on and off.
5. Verify preset recall, sound preferences, Home visibility, and upgrades from old saved settings. Stop and confirm normal audio resumes. Repeat source-switch and tab-close checks.
6. Use speakers or wired headphones for a sustained listening check. Repeat on macOS when available. See [TEST_RESULTS.md](TEST_RESULTS.md) for executed checks.

Run `npm run typecheck` and `npm test`. Run `node tests/chrome-smoke.mjs` with an isolated supported Chrome build. Set `MOODSHIFT_CHROME_PATH` if Chrome is installed elsewhere. See the test report for optional suite switches.
