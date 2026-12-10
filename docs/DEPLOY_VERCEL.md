# MoodShift API on Vercel

The existing Vercel project uses the root Express entry point, Node.js 22, and the configuration in `vercel.json`. The extension production build takes only a public HTTPS origin from `extension/.env.local`. Keep the existing production deployment in service. For validation use a separately authorized release deployment or preview with appropriate network access and credentials.

| Environment variable | Purpose |
| --- | --- |
| `MOODSHIFT_DEPLOYMENT` | `cloud-demo` mode |
| `ALLOWED_EXTENSION_ORIGINS` | Comma-separated exact origins of authorized extension IDs |
| `DEMO_ACCESS_TOKEN` | Random 32–128 character URL-safe private demo token |
| `GEMINI_API_KEY` | Server-side Gemini credential |
| `GEMINI_MODEL` | Optional model override, defaults to `gemini-3.1-flash-lite` |

## Operator verification

1. Use the latest release source in a Vercel preview. Check production branch tracking to avoid an unintended promotion. [Vercel Git deployments](https://vercel.com/docs/git)
2. Confirm the public HTTPS `/health` responds and advertises `X-MoodShift-Release: 2`, `X-MoodShift-Controls: 2`, and `X-MoodShift-Voice: 1`. Presence of a configured key is separate from successful model access.
3. Build and load the extension with the intended HTTPS origin. An unpacked ID depends on installation path and browser. Allowlist the actual unpacked or Store extension origin as appropriate.
4. For a private authorized test, provision the access token locally in the side panel DevTools console and run the [API smoke checks](CLOUD_SMOKE_TEST.md).

```js
{
  const code = prompt('Enter the operator-provided test access code')?.trim();
  if (code && /^[A-Za-z0-9_-]{32,128}$/.test(code)) {
    await chrome.storage.local.set({ moodshiftDemoAccessCode: code });
  }
}
```

The text and voice routes require the release request schema. Browser-origin allowlisting and the bearer token are both checked. Tokens require HTTPS. The proxy also limits request size, validates structured data, and times out upstream calls. Its quotas of 12 requests per minute and 250 per UTC day are per process. A shared private-demo code and per-instance quotas leave AI onboarding and abuse controls unresolved for a public launch.

[Vercel Express documentation](https://vercel.com/docs/frameworks/backend/express) · [Vercel rate limits](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)


## Deploy the Store command contract separately

The shared full-featured API expects isolation mix and layout fields on text and voice requests. The Store sends neither field. The legacy endpoint's HTTP 200 health check therefore does not establish compatibility.

1. Import this repository into a **separate Vercel project** and set its production branch to **chrome-store-release**. Use the repository root and the Express entry point. Keep the existing full-featured project's production branch and alias as they are.
2. Add that project's `GEMINI_API_KEY`, optional `GEMINI_MODEL`, `MOODSHIFT_DEPLOYMENT=cloud-demo`, `DEMO_ACCESS_TOKEN`, and `ALLOWED_EXTENSION_ORIGINS`. Include the exact unpacked and assigned Store IDs in the allowlist. Provision a private demo code only for authorized testers in the existing workflow.
3. Check `/health` for `X-MoodShift-Release: 2`, `X-MoodShift-Controls: 2`, and `X-MoodShift-Voice: 1`. Verify the origin's CORS preflight, denial without credentials, and accepted authenticated text and voice commands.
4. Set `STORE_API_BASE_URL=https://<dedicated-project-domain>` in `extension/.env.local`. Run `npm run build:extension -- --mode production` and load `extension/dist-cloud` in Chrome. Retest authenticated commands and regenerate the Store ZIP from that folder.

The build still accepts the old `API_BASE_URL` setting for local compatibility builds. A package built against the shared alias will retain working local audio controls, lyrics and chords. Its hosted Gemini commands require the new endpoint before distribution.

[Vercel Git projects](https://vercel.com/docs/git) · [Vercel environment variables](https://vercel.com/docs/environment-variables)
