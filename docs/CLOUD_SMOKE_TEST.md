# Cloud smoke tests

Use authorized audio. This backend smoke check makes no Gemini requests.

```powershell
node scripts/smoke-cloud-api.mjs https://YOUR-PROJECT.vercel.app chrome-extension://YOUR_EXTENSION_ID
```

For end-to-end Gemini testing, load `dist-cloud`, capture the chosen tab, and submit a typed and microphone command. Verify local effects still work during a provider failure. [Deployment and build setup](DEPLOY_VERCEL.md)

## 2. Private SSH GPU link

1. Run the [EC2 inference and local playout gate](DEPLOY_AWS_GPU.md#2-copy-only-the-worker-source-and-run-the-gpu-gate). Confirm CUDA is active, max processing is at most 650 ms, processing throughput exceeds 1×, and misses equal zero.
2. Run the worker in local mode and open the [SSH forward](DEPLOY_AWS_GPU.md#3-start-loopback-mode-and-verify-through-ssh). Use the development extension’s ID. Leave the production HTTP ports closed.
3. From the laptop, use the existing authorized fixture and the local benchmark environment. On Windows use the existing stem venv. On other clients, a Python 3.12 venv with `numpy`, `scipy`, `soundfile` and `websockets` suffices for this client probe.

   ```powershell
   $origin = 'chrome-extension://YOUR_LOCAL_EXTENSION_ID'
   $python = '.stem-gate/venv/Scripts/python.exe'
   & $python -m scripts.benchmark_stem_link .stem-gate/assets/fixture.ogg --origin $origin --rate 48000 --seconds 120 --buffer 2.8
   & $python -m scripts.benchmark_stem_link .stem-gate/assets/fixture.ogg --origin $origin --rate 44100 --seconds 120 --buffer 2.8
   ```

4. Record WebSocket RTT, maximum interarrival jitter, and maximum input-to-stem arrival lag. Require all expected output packets in order and zero misses with headroom below the browser buffer. The link test measures network and compute latency. A listening test adds Chrome and audio device scheduling. If either rate misses, increase the buffer in tenths up to 8 seconds and rerun both. If the gate still fails, use Full Mix or the existing local Windows helper. Confirm the development extension selects Instrumental and Vocals through the tunnel, and returns to Full Mix when you close the tunnel.

## 3. Developer WSS

Follow the [AWS ingress setup](DEPLOY_AWS_GPU.md#4-enable-wss-for-approved-developer-networks). Use the same `dist-cloud` extension ID, the configured WSS origin, and the approved developer network. Run the link benchmark at 44.1 and 48 kHz. Verify a connection from outside the approved networks is rejected. In Chrome, switch between Full, Vocals, and Instrumental and confirm that Original bypasses the separated mix. Check tab switching and Stop. Record measured latency and jitter.
