# musicmonkey 1.0.7 · Submission guide

The centered logo and Settings gear appear above the track. Original bypasses effects while keeping the mix. Live mix restores it. Settings → End session releases capture. Test native installation and playback before uploading.

## Dashboard copy

Co-founders · Kartikey and Aayushman. See the [current listing and publisher decisions](../listing/store-listing.md#publisher-decisions).

**Suggested manifest description** (included in the ZIP)

Adjust pitch, EQ and reverb in one Chrome tab. Switch between original audio and your live mix, and save custom presets.

**Single purpose**

Customize the sound of a single selected Chrome tab in real time.

**Detailed description**

Add a little spice to your music.

Click musicmonkey on a playing tab to open the side panel. Adjust pitch, shape the sound with an equalizer, add reverb and save presets. Select Original to bypass effects or Live mix to hear them again. To release the tab, choose Settings → End session.

musicmonkey processes the selected tab’s audio on your device. It reads the selected page’s title, URL and player details to identify playback and keep controls in sync.

**Permission justifications**

| Permission | Suggested answer |
|---|---|
| activeTab | Temporarily access the tab the user selects with the toolbar button to identify the page and connect playback controls. |
| scripting | Inject bundled scripts into the selected tab to monitor media changes, read player metadata and timing, and coordinate playback speed. |
| tabCapture | Stream the selected tab’s audio into a local effects chain for live processing and playback. |
| offscreen | Run the audio stream, Web Audio graph and worklet in a document because the service worker lacks these media APIs. |
| sidePanel | Display the track, live audio controls and presets alongside the selected tab. |
| storage | Save presets and preferences on this device and keep temporary capture and tuning state during the session. |


**Remote code** — No. JavaScript and WebAssembly are bundled. This build requests no host permissions.

**Privacy practices** — Review Website content (tab audio and player metadata) and Web history (selected page title and URL) against the dashboard definitions. Explain local use and complete certifications based on your actual practices.

## Privacy policy draft for your website

Use the [current public policy](../../landing/privacy/index.html) and confirm the publisher contact.

**musicmonkey privacy policy · 1.0.7**

When you select a tab, musicmonkey processes its audio on your device to apply effects and play the result. It does not upload audio. It uses the selected tab’s URL, title, media identifiers, playback timing and player metadata to connect controls, detect track changes and synchronize playback.

The extension does not send audio, page addresses or music metadata to an external service.

Presets and display preferences are stored locally. Remove saved presets from Presets. Temporary capture and tuning state use browser session storage. Uninstalling the extension removes its extension storage.

Confirm the Limited Use statement and contact details in the [dashboard worksheet](../privacy/dashboard-declarations.md).

## Submission checklist

- Register in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), accept terms, pay the one-time fee if new, verify contact email and enable Google 2-Step Verification. Complete trader status and any required identity or business verification for your markets.
- Upload the final ZIP with manifest.json at root. Increase the version if replacing an already uploaded build. Use publisher musicmonkey, English, Free, Public and All regions. Verify regional eligibility. Use the detailed description and category in the listing guide.
- Provide the 128 × 128 icon and 1–5 actual screenshots at 1280 × 800 or 640 × 400. Show Listen, Effects and Presets with rights-cleared content.
- Enter the privacy URL, purpose, permission explanations, remote code answer, data disclosures and certifications. Keep listing, policy and UI consistent.
- In a clean Chrome profile, test a public playable page, pitch/EQ/reverb, preset persistence, End session, closing the panel, closing or navigating the tab, switching tabs and restoring player speed. Verify only one tab is processed. Test the minimum supported Chrome version and current stable.
- Verify offline operation and check that there are no external requests from the extension.
- Give reviewers a public playable demo URL. Ask them to select the playing tab, enable pitch, switch between Original and Live mix, then choose Settings → End session.

## Official references

[Registration](https://developer.chrome.com/docs/webstore/register) · [Listing and images](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) · [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [User data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) · [Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Publishing](https://developer.chrome.com/docs/webstore/publish)
