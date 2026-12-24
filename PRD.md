# musicmonkey public release requirements

**Platform:** Chrome 116+ on Windows and macOS. **Distribution:** Manifest V3, free Chrome Web Store listing, pending release review.

## Version 1.0 scope

The first Store edition processes audio locally with Listen, Effects and Presets. The [release checklist](CHROME_STORE_CHECKLIST.md) defines its scope. Lyrics, Chords, commands and voice below apply only to connected builds. Only saved presets persist for later reuse of a mix. Live effects return to neutral on detected media changes.

## User flow

Open a playing tab, click the musicmonkey toolbar action, and continue hearing it as the side panel opens. Apply an effect or a local preset. Listen in Original or Modified, adjust the mix and save it locally. Closing the side panel and changing tabs leave the selected session running. Clicking musicmonkey on a new source switches capture. Settings → End session ends capture and restores the source tab’s direct output.

## Audio and playback

- The service worker creates one offscreen document for the selected tab. The offscreen document owns the live capture stream, context, graph and settings. Reconnect to offscreen truth on worker wake or reopening.
- Preserve the existing bounded control ranges in the shared effect, EQ, reverb and pitch definitions. Start the base effects neutral and retain the user’s stored tuning preferences. Smooth transitions and use one output route.
- Pitch shifting is stereo using packaged Signalsmith Stretch. The Original/Modified monitor crossfades the raw source with the complete processed output. Slowed + Reverb can request a temporary change to supported YouTube player speed.


## Connected builds only

- Fetch lyrics from LRCLIB only when Lyrics is open. Keep synchronized display, recording selection, timing correction and caption fallback.

- Locally estimate major/minor chords from the capture while Chords is visible. Label estimates, provide recent history and diagrams, account for output latency, and clear stale estimates on source changes, ads and detected seeks.

## Commands and privacy

Text and user-initiated microphone commands use the Vercel Gemini proxy in production. The local development proxy is limited to loopback. Validate input and output and apply only registered actions to the current revision. Preserve all unmentioned controls and give clear feedback for unsupported requests. The short microphone recording is distinct from tab audio. Tab audio, chord analysis, presets, and local settings stay on the device. Explain third-party requests and optional sharing of sound preferences in the interface and privacy disclosure.

## Release constraints and acceptance

Use only packaged code and WebAssembly. The Store runtime uses activeTab and no host permissions. Connected builds use the configured API and LRCLIB. Use authorized content for tests and keep credentials in backend configuration. Native applications, simultaneous sources, and vocal or instrument isolation are outside release scope.

See [README.md](README.md) for Chrome acceptance, [TEST_RESULTS.md](TEST_RESULTS.md) for observed results, and [CHROME_STORE_CHECKLIST.md](CHROME_STORE_CHECKLIST.md) for publication gates.
