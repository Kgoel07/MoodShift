# musicmonkey privacy policy

This policy covers the Chrome Web Store edition of musicmonkey, version 1.0.4. The developer is Kgoel07. Other development builds may offer online services and are outside the scope of this policy.

## What happens when you select a tab

Clicking the toolbar icon starts audio processing on the tab you select. That tab can include speech or other private audio. musicmonkey processes the audio in memory on your device to play effects and show the audio meter. It does not save a recording, use the microphone or upload the audio.

musicmonkey reads the selected tab’s title, web address, playback state and available media information such as track title, artist and media source. It uses these details to identify the selected tab, detect playback changes and ads, reset the mix and manage playback speed on supported players. It does not build a browsing history.

Closing the panel or switching browser focus leaves processing active. Use **Stop** in the panel or close the selected tab to end capture. Choosing another source ends the previous capture. Playback information is held temporarily in memory. The extension keeps session and tab identifiers and any pending tuning settings in Chrome session storage.

## What stays on your device

Saved mixes, EQ presets and interface choices are stored in your Chrome profile. You can delete individual presets from their controls. Removing the extension removes its local extension data. Chrome clears session storage when the browser restarts.

## Sharing and contact

This edition runs without a musicmonkey account or backend. When you open Lyrics, musicmonkey looks for a matching recording. It repeats the lookup as songs change while Lyrics stays open. A recent match can be reused from the session cache. For a network lookup, musicmonkey sends the song title and artist, including any corrections you submit, to LRCLIB over HTTPS. LRCLIB receives your IP address and the extension’s name and version. The request omits cookies. LRCLIB controls its own retention of requests.

Leaving Lyrics stops new lookups and cancels pending searches. A request already sent may have reached LRCLIB. A synchronized line already loaded for the same song can continue to appear on Listen. If you close the panel from Lyrics, it reopens on Listen.

Lyrics, recent queries and corrections may be held temporarily in Chrome session storage. Recording choices and timing preferences are stored locally. A recording choice may include a local track identifier derived from site and media metadata. Audio samples, tab addresses and saved mixes are excluded from lyrics requests. The extension includes no analytics, advertising or data sales. musicmonkey uses data only for the features described here and follows the Chrome Web Store User Data Policy, including its Limited Use requirements.

For support or privacy questions, visit the [musicmonkey support page](https://musicmonkey.net/support/). The public policy is available at [musicmonkey.net/privacy](https://musicmonkey.net/privacy/).
