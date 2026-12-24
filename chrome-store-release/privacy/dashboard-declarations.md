# Privacy Practices · musicmonkey 1.0.7

## Single purpose

Give users live control over the sound of one selected Chrome tab, with reusable mixes.

## Permission fields and remote code

Paste the [six API explanations](permission-justifications.md). Answer **No** to remote code. All executable JS and WASM ship in the ZIP. The manifest has no host permissions. Supply https://musicmonkey.net/privacy/ after verifying the updated public policy.

## Data usage worksheet

The policy must describe handling even when processing stays on the device. Use the dashboard's actual category definitions when selecting collection checkboxes. [Chrome privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

| Category | Evidence and proposed answer for owner review |
|---|---|
| Website content | Review selected-tab audio and player metadata processed locally. Disclose their use in the policy and confirm the dashboard category. |
| Web history | Disclose selected-page title and URL access in the policy. The extension observes the chosen tab and can keep track identifiers locally. It does not assemble a history of visits or transmit a URL list. Confirm the checkbox if the dashboard includes individual page titles or URLs under its definition. |
| User activity | Disclose local playback state, timing, seeks and user controls. No behavioral analytics, keystroke recording or interaction logs are sent. Confirm if the field includes local playback events. |
| Location | The extension uses no location API or external lookup. The website host handles ordinary web requests separately. |
| Personally identifiable information | The extension has no account or contact form. Review any separate support workflow. |
| Personal communications | No communications feature or targeted collection. Private speech can occur in local tab audio. Disclose that incidental access in the policy. |
| Health, financial/payment, authentication | No targeted collection or transmission identified. Incidental content in arbitrary audio alone does not justify marking these categories collected. |

### Pasteable handling explanation

musicmonkey processes the selected tab’s audio locally in memory. The extension reads the selected tab’s title, URL and playback metadata for source identification, track changes and timing. Settings and saved mixes stay in the Chrome profile. The extension processes playback data locally and has no external service, advertising or analytics.

## Owner decisions

- Verify the publisher’s practices for website hosting and support separately from extension data.
- Confirm that the business, provider relationship, support workflow and public policy meet Chrome's limits on use, transfer, sale, personalized advertising, human access and credit or lending decisions. Verify the public Limited Use statement before publishing. The reviewed Store code contains no sale, advertising or lending use.
- Only the publisher can confirm dashboard categories and sign the live certifications. This worksheet records proposed answers. [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use)
