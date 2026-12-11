# Deploy MoodShift Gemini on Vercel

## Projects and command contracts

| Project | Production branch | Extension outputs | Commands |
| --- | --- | --- | --- |
| Existing developer API | `ui-redesign` | `extension/dist-cloud` from either branch | Full requests use `/api/interpret/v2` and `/api/interpret/voice`. Store requests use `/api/store/interpret/v2` and `/api/store/interpret/voice`. |
| Dedicated public API | `chrome-store-release` | `extension/dist-public` | Store text and voice only. The Store routes use strict settings schemas and reject fields such as `stemMode`. |

The developer API validates the two request shapes separately. Its Store interpreter also rejects isolation actions in model output. The public API's registry has no stem controls. Both advertise Store contract `3`, Controls `2`, and Voice `1` through `/health`. The local build on either branch uses the branch’s loopback proxy at `127.0.0.1:8787`.

## Configure the two projects

1. In the existing Vercel project, open **Settings → Environments → Production → Branch Tracking**. Select `ui-redesign` and keep the current developer domain. Preview the new developer build with its own environment configuration before making it production.
2. Import the same GitHub repository into a **new** Vercel project. Set the root to the repository root, use Express on Node.js 22, and select `chrome-store-release` for Production Branch Tracking. Use this project's separate HTTPS domain for the public extension. Leave the branches' Git history on `main` as it is. [Vercel Git projects](https://vercel.com/docs/git)
3. In Upstash Console, create a Redis database on the free plan, preferably near the Vercel function region. Use a single primary and copy its HTTPS REST URL and writable REST token from **Details → REST API**. Both projects may share this database with separate namespaces. Use two databases if you also want separate provider command allowances. [Upstash Redis setup](https://upstash.com/docs/redis/overall/getstarted) · [REST API](https://upstash.com/docs/redis/features/restapi)
4. In Google AI Studio, create or select independent developer and public projects. Choose a text-and-audio model with structured output, and use separate API keys. For public, enable billing manually in the intended paid Gemini project. Begin with an approximately $10 monthly target. Set a project spend cap where AI Studio offers one. Set Cloud Billing scoped budget alerts independently and review Gemini usage and model token pricing. Alerts and application request counts do not guarantee a dollar ceiling. [Gemini billing](https://ai.google.dev/gemini-api/docs/billing) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Cloud Billing budgets](https://cloud.google.com/billing/docs/how-to/budgets)
5. Enter the runtime variables below in **Vercel → Settings → Environment Variables** for each project. Remove the obsolete `DEMO_ACCESS_TOKEN` variable from active Vercel environments and rotate or retire old reachable deployments as appropriate. Deploy each chosen branch only after configuration. Use restricted Preview credentials and avoid assigning production secrets to unrelated preview branches. Keep the exact HTTPS domain used by Chrome accessible without an interactive Vercel login. [Vercel environment variables](https://vercel.com/docs/environment-variables)

The Git build guard skips a deployment while the branch's mode, Redis variables, counter secret or extension allowlist are unset. After you configure the project, trigger a fresh deployment of the intended branch. [Vercel ignored build configuration](https://vercel.com/docs/project-configuration/vercel-json#ignorecommand)

### Backend runtime environment

| Variable | Developer | Public |
| --- | --- | --- |
| `MOODSHIFT_DEPLOYMENT` | `developer` | `public-release` |
| `GEMINI_API_KEY` | Developer project's secret | Paid public project's secret |
| `GEMINI_MODEL` | Model ID, default `gemini-3.1-flash-lite` | Same default, use the model enabled for this project |
| `ALLOWED_EXTENSION_ORIGINS` | Exact comma-separated `chrome-extension://<id>` origins | Exact unpacked test ID and eventually the assigned Store origin |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | HTTPS origin and writable secret token | Same settings for this project's database |
| `RATE_LIMIT_KEY_SECRET` | At least 32 random characters, kept stable | Separate secret, kept stable |
| `RATE_LIMIT_PER_MINUTE` | 8 per IP | 10 per IP |
| `RATE_LIMIT_PER_INSTALLATION_DAY` | 35 | 50 |
| `RATE_LIMIT_PER_IP_DAY` | 75 | 200 |
| `GLOBAL_DAILY_REQUEST_LIMIT` | 250 | 5,000 |
| `AI_ENABLED` | `true` by default | `true` by default |

Generate each counter secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Treat it like the Redis token. Setting `AI_ENABLED=false` and redeploying disables paid calls. Local DSP, lyrics, chords, and presets remain in the extension. Hosted startup requires complete Redis configuration in both modes. For loopback, run `npm run dev:server` with `server/.env`; Redis is unnecessary there.

### Extension build environment

Copy `extension/.env.example` to the ignored `extension/.env.local`. Keep browser-visible values here only.

| Variable | Purpose |
| --- | --- |
| `DEV_API_BASE_URL` | Existing HTTPS developer origin used on both branches. `API_BASE_URL` is a legacy cloud alias. |
| `PUBLIC_API_BASE_URL` | Separate public HTTPS origin, required for public builds. |
| `STEM_WS_URL`, `STEM_DELAY_SECONDS` | Full cloud build only. Keep the existing WSS origin and measured buffer. Local uses the existing loopback worker. Migrate cloud ingress before trying it with the updated extension. |

| Command | Output | Branch |
| --- | --- | --- |
| `npm run build:extension:local` | `extension/dist` | Either |
| `npm run build:extension:cloud` | `extension/dist-cloud` | Either |
| `npm run build:extension:public` | `extension/dist-public` | Store only |

The old `npm run build:extension` means local; adding `-- --mode production` means cloud developer. Each build clears just its own output. For the developer extension ID, open `chrome://extensions`, enable Developer mode, load **the same absolute `dist-cloud` path** on each branch, and copy its ID. Reload after switching builds. Load `dist-public` into an isolated test profile to get its unpacked ID. Copy the actual assigned item ID from the Chrome Developer Dashboard and add that exact public origin before publication.

## Verify and package

1. Run `node scripts/smoke-cloud-api.mjs https://YOUR_PROJECT.vercel.app chrome-extension://YOUR_ID` against both projects. This checks health and browser-origin handling without a Gemini call.
2. From the shared developer directory, verify a typed and a microphone command in the full build, then rebuild that same path on the Store branch and repeat. Verify the public build separately using the public backend. Confirm that a bad origin is rejected, 429 responses include retry timing, and local sliders and presets still work during a failure.
3. Run `npm run build:extension:public` and then `npm run package:extension:public` on `chrome-store-release`. Use `extension/moodshift-chrome-store.zip`. The packager accepts only the audited public directory. Complete the Store privacy and content-rights checks before distribution.

## Redis usage and monitoring

Only validated online command requests consult Redis. Each check makes **one REST request** with an atomic `EVAL`. The script reads at most four counters. It makes four increments and up to four expiry writes for an accepted request, and no writes for a denial. Authentication relies on neither the extension ID nor the anonymous installation ID. Vercel's ingress IP is used for independent network quotas. A backend secret HMACs canonical IPs and installation IDs before they become Redis keys. MoodShift stores only counters. The extension stores a random installation ID locally. No prompts, recordings, or lyrics go to Redis. [Vercel request headers](https://vercel.com/docs/headers/request-headers)

Minute quotas use wall-clock minute boundaries. Day quotas reset at **00:00 UTC**. Keys expire at the same boundaries. Both voice and text count against the same quotas. Rejected requests report `Retry-After`. A Redis timeout or error prevents the model call. Gemini is called at most once per accepted request. The recording timer is eight seconds, and hosted validation tolerates up to 250 ms for the recorder to finish delivering packets.

At 5,000 accepted calls every day in a 31-day month, the public project would send **155,000 EVAL requests**, plus one for each eligible denial. The developer default adds up to 7,750. One REST check can execute 4 reads, 4 increments, and up to 4 expiry writes. These are measured application command counts from the implementation, not verified Upstash invoice counts. Compare the Upstash **Usage** delta before and after a controlled batch to determine billing treatment for Lua subcommands on the chosen plan. If only top-level commands count, the accepted-call estimate is below the listed 500,000 monthly free commands, and 155,000 commands at the published pay-as-you-go rate of $0.20 per 100,000 would be about $0.31. If inner operations count, accepted-call traffic alone can exceed free usage. Denied traffic also consumes Redis resources. [Upstash pricing](https://upstash.com/pricing/redis)

Each UTC day can hold up to roughly three keys per accepted call plus the global key at the public default, including short-lived per-minute keys. Budget low single-digit MB for those counters and check measured memory in Upstash. At the Free command ceiling, Redis errors will pause hosted Gemini. Monitor command volume and storage in Upstash, provider consumption in AI Studio, and Vercel rejected traffic. Restrict developer API traffic using a Vercel Firewall IP rule where practical, and configure an edge rate rule for public command routes to reduce abusive rejected traffic before Redis. Upgrade only after reviewing measured usage.
