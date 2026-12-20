# MusicMonkey AI Playground

Developer test only. Disable other copies. Extract musicmonkey-ai.zip to a permanent folder and load it unpacked from chrome://extensions. Select a playing tab, then open Listen. The three buttons fill in examples. Preview example locally uses fixed actions without sending the prompt. Undo sound restores the last audio settings until the next change. It does not undo display settings.

The arrow sends a live command through moodshift-tan.vercel.app and requires the compatible developer backend on ui-redesign with your unpacked extension origin allowed. Commands include current controls, saved mix names, audio measurements and enabled preferences. Voice sends a recording. This connected build also supports online lyrics. Keep credentials on the server. Do not submit this test ZIP to the Store.

Build with DEV_API_BASE_URL=https://moodshift-tan.vercel.app and npm run build:extension:cloud. Zip the contents of extension/dist-cloud. Run node --import tsx scripts/test-playground.mjs for simulated commands. Adding --live uses the server-side GEMINI_API_KEY and sends up to three synthetic requests to Gemini, consuming quota.
