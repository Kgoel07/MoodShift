# Permission justifications · Store 1.0.7

Paste these into the individually named dashboard fields after verifying that the uploaded manifest is the matching Store ZIP.

| Manifest field | Justification |
|---|---|
| activeTab | Temporarily access the specific tab selected by the user through the toolbar action. The tab title and playback information identify the audio source and help detect media changes. |
| scripting | Inject the packaged playback observation code into the selected tab's top frame, including supported playback-rate controls for the Slowed + Reverb effect and media timing. |
| tabCapture | Obtain the selected tab's audio stream after the user clicks the toolbar icon, enabling live audio effects and monitoring. |
| offscreen | Run the audio capture stream, AudioContext and DSP in a durable offscreen document while the side panel is closed or the service worker sleeps. |
| sidePanel | Show the mixer, effects, settings and presets alongside the user's playing tab. |
| storage | Store saved mixes, EQ presets, local interface choices, temporary capture state in the user's Chrome profile. |

**Remote code answer** — No. The 19-file package includes all JavaScript and the Signalsmith Stretch WASM module. The manifest's `wasm-unsafe-eval` enables local WASM compilation. No externally downloaded executable code is used.
