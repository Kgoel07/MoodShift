# Local reverb audio effects

## Try it in Chrome

1. Run `npm run build:extension`. If you use the production extension, run `npm run build:extension -- --mode production` instead.
2. Reload your existing MoodShift entry in `chrome://extensions`. Its unpacked directory must be `extension/dist` for development or `extension/dist-cloud` for production. Reload an already-open YouTube page to install its updated content script.
3. Play a local audio file in a browser tab, or play authorized audio on YouTube. Click the MoodShift toolbar icon on that tab.
4. Open **Settings → Reverb**. Select a reverb preset, adjust Amount and Duration, and toggle Enable reverb. The feature works with no proxy running.
5. Try Original and Modified. Reverb applies to both; Original still bypasses the other DSP controls. Disable reverb for a dry A/B comparison.
6. On YouTube, note the current playback speed, then choose Slowed + Reverb. The status reports the actual applied speed. Change presets, disable reverb, Stop, or switch capture to another tab and verify the previous speed returns.
7. Close and reopen the side panel, pause/resume the source, and save a customized result under My Presets. Change the reverb and reapply that saved preset.

Amount uses the existing safe 0–55% reverb-mix range. Duration ranges from 0.4–4.0 seconds. Moving Amount to zero disables processing while remembering the last positive amount for the enable toggle. Duration changes are applied on release rather than regenerating an impulse response on each pointer move.

| Preset | Initial amount | Initial duration | Character |
| --- | --- | --- | --- |
| 🌙 Dreamy Reverb | 28% | 2.4 s | Warm, smooth, atmospheric |
| 🏛️ Concert Hall | 24% | 2.8 s | Brighter stereo reflections with a little more predelay |
| 🌧️ Slowed + Reverb | 34% | 3.4 s | Darker, longer tail; optional source slowdown |

## Audio routing and state

The existing offscreen document remains the audio owner. Each capture uses one AudioContext. The existing `reverbMix` effect field remains authoritative for audible amount; the old fixed reverb branch was replaced rather than duplicated.

```text
Captured source → Original branch ─────────────────────────┐
Captured source → existing DSP → Modified ┤
                                                         ↓
                     monitor mix → pitch → EQ → local reverb → master/mute → limiter → speakers
```

There is one dry route through the reverb stage. Stereo impulse responses are generated locally with distinct predelay, tonal damping and decay. Constant-power-style dry/wet gains are conservative, with reduced wet return level. No music or effect request goes to a server. Reflection predelay affects the wet signal. Physical speaker latency has not been measured.

Impulse changes coalesce for 80 ms. Old and new wet returns crossfade over 300 ms, and faded returns disconnect after 350 ms. At zero amount there are no connected convolution returns after the fade. A four-entry LRU cache bounds retained response buffers; one maximum-length stereo response uses about 1.54 MB at 48 kHz. Stop clears timers, cache and graph connections. Amount changes reuse the active response.

The offscreen state includes preset, duration, last positive amount and actual speed status. Changes increment the existing effects revision, so stale Gemini responses cannot overwrite a newer local reverb edit. Gemini's existing reverb amount field remains compatible. Home presets and Gemini amount changes use the current reverb style/duration. The side panel reads this authoritative state when reopened; switching Home and Settings does not reapply an effect.

My Presets optionally stores the new reverb metadata alongside the unchanged audio settings. Existing version-1 presets without metadata remain valid and are not rewritten during listing. A new saved preset restores its metadata and audio settings in the same acknowledged effects command. A new capture starts neutral; use My Presets to explicitly carry a customized configuration across captures.

## Slowed + Reverb limitations

Speed control is intentionally limited to the existing YouTube watch-page content script. Other sources receive the reverb immediately and show **Reverb active. Slowing is supported on YouTube only.** No new permissions, scraping, downloader, global browser setting or audio time-stretching system was introduced.

On supported YouTube playback, MoodShift requests 85% of the source's prior rate, so 1.0× becomes 0.85× and 1.25× becomes 1.0625×. Pitch behavior remains the browser's native behavior; no pitch-shift effect is promised. The script avoids ads and unsupported player speeds. If the user changes speed in the player, that choice takes priority. Re-select the preset to explicitly enable slowing again.

The offscreen capture renews a short speed lease every two seconds while slowing is active, independently of the panel. Normal disable, preset change, Stop and source switch request restoration immediately. The page restores the prior rate after seven seconds without renewal, covering extension reload/crash. Navigation releases the current video. Restoration does not overwrite a newer user-selected rate. A busy player has a bounded 1.2-second acknowledgment deadline, and the audio effect remains usable when speed control fails. Reload an existing YouTube page if the updated content script is unavailable.

Lyrics follow the player’s actual playback rate. Local chord estimates follow the captured signal as the source slows down.

## Automated checks

```powershell
npm run typecheck
npm test
npm run build:extension
npm run build:extension -- --mode production

$env:MOODSHIFT_REVERB_TEST = '1'
node tests/chrome-smoke.mjs

# Optional: use your own local MP3 instead of the WAV fixture.
$env:MOODSHIFT_REVERB_AUDIO = 'C:\path\to\song.mp3'
# Optional: verify speed and restoration on a real YouTube watch page.
$env:MOODSHIFT_REVERB_YOUTUBE = 'https://www.youtube.com/watch?v=kTJczUoc26U'
node tests/chrome-smoke.mjs
```

The Chrome runner uses a synthesized WAV unless a local audio fixture is supplied. It measures tails in OfflineAudioContext and the live tab capture graph. See [TEST_RESULTS.md](../TEST_RESULTS.md) for exercised checks and outstanding listening tests.
