# musicmonkey · Store submission draft

## Listing

**Name** — musicmonkey

**Summary** — Shape audio in one Chrome tab with live pitch control, equalizer, reverb, custom presets and local chord estimates.

**Suggested category** — Tools, or the closest audio category available in the dashboard. Use English, free pricing and private distribution for the first test.

### Description

Change the sound of one playing Chrome tab. Lower the key to sing along, bring out a bass line or give a track more space. Compare the original and the live mix as you listen.

- Shift pitch by up to six semitones in either direction.
- Adjust six EQ bands or open the detailed equalizer for finer control.
- Try reverb, echo, filters and distortion.
- Save your own mixes or choose a built-in mood.
- Follow estimated chords with guitar and piano diagrams.

Start playback, click the musicmonkey toolbar icon and adjust the controls in the side panel. Processing continues when you close the panel. Click Stop to return to the normal tab audio.

The mix resets when musicmonkey detects a new track, video or ad. Detection depends on the player. Chords are estimates and complex recordings can be difficult to identify. Pitch processing adds a short delay. Protected audio, browser pages and some embedded players may not work.

Audio processing runs on your device. No musicmonkey account, API key or companion application is required.

## Links and assets

- [Privacy policy](https://github.com/Kgoel07/MoodShift/blob/release/v1.0.0/docs/store/PRIVACY.md)
- [Support](https://github.com/Kgoel07/MoodShift/issues)
- [128 px icon](../../extension/assets/icon-128.png) and [440 × 280 promotional tile](assets/promo.png)
- 1280 × 800 screenshots in order of upload: [Listen](assets/listen.png), [Equalizer](assets/shape.png), [Chords](assets/chords.png), [Presets](assets/presets.png). These show the packaged UI with sample playback data. Confirm that the final version matches and that the publisher owns the brand assets.

## Privacy practices

**Single purpose** — Shape and monitor the live audio of the browser tab the user explicitly selects.

| Permission | Reason |
| --- | --- |
| activeTab | Temporarily access the tab selected by the toolbar action to display its title and follow playback changes. |
| scripting | Inject bundled playback detection and supported speed controls into the selected tab’s top frame. |
| tabCapture | Obtain a live audio stream from that tab for local processing and playback. |
| offscreen | Keep the Web Audio graph running when the panel closes or the service worker sleeps. |
| sidePanel | Display the mixer beside the playing tab. |
| storage | Keep user-created presets, EQ settings and temporary capture identifiers in Chrome. |

**Remote code** — No. JavaScript, fonts and the Signalsmith Stretch WebAssembly processor ship inside the ZIP. The CSP permits local WebAssembly compilation. No external code is downloaded.

**Data disclosure** — Audio, tab title, URL, player metadata, activity and preset names are handled locally. No extension data is transmitted off device in this edition. The extension does not record from a microphone, track users or share data for advertising. Review the exact dashboard questions about local use versus collection before certifying. Disclose local handling in the policy even when a question is limited to off-device transfers.

## Reviewer instructions

Use Chrome 116 or newer. No login, credentials, backend setup or payment is needed.

1. Start audio on an ordinary HTTPS page with playable, unprotected media. Pin musicmonkey and click its toolbar icon while that tab is selected.
2. On Listen, choose Underwater. Compare Original and Live mix. Move Pitch to +2, then reset it. On Effects, open the detailed EQ editor.
3. On Presets, save and recall a mix. Chords displays estimates when the input has sustained musical tones.
4. Close and reopen the panel while the track continues. Move to another track on a supported player and check the reset. Click Stop and verify direct playback resumes.
