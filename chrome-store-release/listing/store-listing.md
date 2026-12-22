# musicmonkey · Chrome Web Store 1.0.4

| Dashboard field | Value |
|---|---|
| Name | musicmonkey |
| Summary | Transform your browser audio with live pitch shifting, equalizer, reverb, and personalized sound presets. |
| Category | Entertainment |
| Primary language | English |
| Pricing | Free |
| Website | https://musicmonkey.net/ |
| Support | https://musicmonkey.net/support/ |
| Privacy policy | https://musicmonkey.net/privacy/ |

The name and summary come from the Store manifest. The summary uses 105 of 132 characters. [Chrome manifest description](https://developer.chrome.com/docs/extensions/reference/manifest/description)

## Detailed description

Same song. Different feeling.

Bring the bass forward on a favorite track. Lower the key to sing along, or give a quiet recording the space of a concert hall. With musicmonkey, you can hear each change as you make it and switch back to the original whenever you like.

Play audio in a Chrome tab and click the musicmonkey toolbar icon. The side panel opens beside the player. Start with a mood like Dreamy, Warm or Bass Boost, then make it your own.

• Shift pitch up or down by up to six semitones at the same tempo.
• Shape bass, mids and highs with a six-band equalizer and an interactive EQ graph.
• Adjust reverb and echo, soften the highs with a filter or add distortion.
• Compare Original and Live mix, then save a personalized preset for another song.
• Open Lyrics to follow a matching recording. Choose another version or adjust timing when needed. On supported players, page captions can fill in when lyrics are unavailable.

Closing the panel keeps the audio effects running. Click the toolbar icon on another playing tab to switch sources. Click Stop to end capture and restore normal playback.

Your selected tab’s audio is processed on your device. The extension reads the tab title, address and available playback information to identify the source and detect track changes. Saved mixes stay in your Chrome profile. Opening Lyrics starts song lookup. When a network search is needed, musicmonkey sends the title and artist to LRCLIB. Lookups follow new tracks while Lyrics stays open. Leave Lyrics to stop new searches.

Requires desktop Chrome 116 or later. Protected audio, browser pages and some embedded players may be unavailable. Pitch processing adds a short delay. Live effects reset on detected track, video or ad changes. Slowed + Reverb can change playback speed on supported YouTube players. Lyrics availability and timing depend on the recording and player.

## Listing notes

The description uses pitch, equalizer, reverb, bass, presets and synchronized playback in context. Use the [five screenshots in order](../assets/README.md) and the [release notes](release-notes.md). Verify the three public URLs after deploying the matching site.

## Reviewer instructions

Use desktop Chrome 116+ with unprotected audio you may play. No sign-in, paid service, microphone permission or API key is required.

1. Play a track with title, artist and duration metadata. Click the musicmonkey toolbar action. Listen, Effects and Presets work without a lyrics search.
2. Choose Dreamy, compare Original and Live mix, adjust Pitch and open Effects → Shape → Open Domain Expansion EQ. On Presets, save a mix, change a control and recall the saved mix.
3. Open Lyrics and allow LRCLIB access. A match may come from the session cache. Try Change version if available, seek and adjust timing. Leave Lyrics open for the next track. Return to Listen to see the synchronized line where available. A further track change on Listen should make no new lyrics request.
4. Close the panel and confirm capture continues. Reopen from the toolbar, switch to another playing tab via its toolbar action, then click Stop and check direct playback.
