# Privacy Practices · musicmonkey 1.0.4

## Single purpose

Give users live control over the sound of one selected Chrome tab, with reusable mixes and optional synchronized lyrics for that playback.

## Permission fields and remote code

Paste the [six API explanations and one host explanation](permission-justifications.md). Answer **No** to remote code. All executable JS and WASM ship in the ZIP. The optional LRCLIB search returns data. Supply https://musicmonkey.net/privacy/ after verifying the updated public policy.

## Data usage worksheet

The policy must describe handling even when processing stays on the device. Use the dashboard's actual category definitions when selecting collection checkboxes. [Chrome privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

| Category | Evidence and proposed answer for owner review |
|---|---|
| Website content | **Select.** Audio, captions and track metadata are handled locally. Opening Lyrics can transmit site-derived song title and artist or user corrections to LRCLIB. |
| Web history | Disclose selected-page title and URL access in the policy. The extension observes the chosen tab and can keep track identifiers locally. It does not assemble a history of visits or transmit a URL list. Confirm the checkbox if the dashboard includes individual page titles or URLs under its definition. |
| User activity | Disclose local playback state, timing, seeks and user controls. No behavioral analytics, keystroke recording or interaction logs are sent. Confirm if the field includes local playback events. |
| Location | LRCLIB sees the network IP. If the field includes IP address, **select** for that transfer. No GPS, geolocation API or extension geolocation inference. |
| Personally identifiable information | No extension account, contact profile or persistent installation identifier is sent. Review provider treatment of request IP and query logs. The product/version header identifies software. |
| Personal communications | No communications feature or targeted collection. Private speech can occur in local tab audio. Disclose that incidental access in the policy. |
| Health, financial/payment, authentication | No targeted collection or transmission identified. Incidental content in arbitrary audio alone does not justify marking these categories collected. |

### Pasteable handling explanation

musicmonkey processes the selected tab’s audio locally in memory. The extension reads the selected tab’s title, URL and playback metadata for source identification, track changes and timing. Settings, saved mixes and recording choices stay in the Chrome profile. Opening Lyrics starts lookup for eligible tracks and subsequent track changes while that view stays open. A cache miss or explicit search sends the normalized title and artist to LRCLIB over HTTPS, with the application name and version. LRCLIB sees the request IP. Tab audio, captions, tab addresses and presets are excluded from the query. Leaving Lyrics cancels pending work. The extension includes no advertising or analytics.

## Owner decisions

- Check LRCLIB's current logging, retention, onward use and transfer terms. Confirm rights to retrieve and display lyrics in the intended territories. Software licensing alone does not establish rights to lyrics.
- Confirm that the business, provider relationship, support workflow and public policy meet Chrome's limits on use, transfer, sale, personalized advertising, human access and credit or lending decisions. Verify the public Limited Use statement before publishing. The reviewed Store code contains no sale, advertising or lending use.
- Only the publisher can confirm dashboard categories and sign the live certifications. This worksheet records proposed answers. [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use)
