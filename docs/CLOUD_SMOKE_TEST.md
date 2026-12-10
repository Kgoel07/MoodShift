# Cloud API smoke test

Run this against an authorized Vercel release deployment with the installed extension’s exact origin. It verifies the release version, preflight and denied requests without invoking Gemini.

```powershell
node scripts/smoke-cloud-api.mjs https://YOUR-PROJECT.vercel.app chrome-extension://YOUR_EXTENSION_ID
```

With PowerShell 7.2+, optionally enter the test token privately and send one synthetic Gemini request.

```powershell
$env:MOODSHIFT_SMOKE_TOKEN = Read-Host 'Private demo access code' -MaskInput
try {
  node scripts/smoke-cloud-api.mjs https://YOUR-PROJECT.vercel.app chrome-extension://YOUR_EXTENSION_ID --authorized
} finally {
  Remove-Item Env:MOODSHIFT_SMOKE_TOKEN
}
```

Then provision the unpacked extension on an authorized Chrome profile, capture a playing tab, and try both a typed and a recorded pitch command. Verify the change is acknowledged only after the audio engine accepts it. Repeat with a wrong or missing token and check that local effects continue working. [Vercel setup](DEPLOY_VERCEL.md)
