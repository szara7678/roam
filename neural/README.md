# Neural Lab · AntBot

[Run the preset](https://szara7678.github.io/roam/neural.html) · [Three-way results](report.json) · [900 episodes](../reports/v13.csv)

Compare a navigation network to the existing P controller. Replay either trace, scrub, toggle LiDAR and export inputs, raw outputs, timing and terminal metrics. Try Gangnam with 30 pedestrians and seeds **13500** (all arrive) and **13513** (both networks contact a pedestrian). Each comparison uses the same initial condition. Replay renders states recorded during simulation.

## Choose a runtime

| Mode | Model location | How it runs |
| --- | --- | --- |
| GitHub Pages | Bundled 116,083-byte compact ONNX | In-browser WASM, no file picker or server dependency |
| Local build | A trusted, self-contained ONNX file up to 16 MiB | Browser file picker, the file stays in the browser |
| Private server | Path on the server | One resident ONNX Runtime session, one Node simulator per episode, CPU or optional CUDA |

Use Node 24 and Python 3.11 or 3.12. Run from the repository root. For local files only, use the following commands.

```sh
npm ci
npm run build:local
python -m http.server 8130 --bind 127.0.0.1 --directory dist
```

Open [Neural Lab](http://127.0.0.1:8130/neural.html), select **Local ONNX**, choose the file and run. Only load trusted models. The file size limit is a UI guard, not a memory guarantee.

## Private backend

After the local build, use the following server in place of the static HTTP server.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install numpy onnxruntime==1.22.1
python neural/server.py neural/compact.onnx
```

Replace the path with your own trusted ONNX checkpoint or `out/wide.onnx`. For a GPU host use a separate environment with compatible CUDA libraries and `onnxruntime-gpu` in place of `onnxruntime`, then pass `--cuda`. Startup checks the requested provider, input and output. Individual operators may still run on CPU. Only CPU was tested here.

On a remote host, run the build and server there. From your workstation use `ssh -N -L 8130:127.0.0.1:8130 user@host`. Open [the private lab](http://127.0.0.1:8130/neural.html), select **Private server**, then **Run comparison**. The browser never needs the server model. Keep checkpoints outside dist. This is a single-user research server. It binds to loopback, checks Host and Origin and relies on local access or SSH authentication. It has no application accounts or public upload service. Do not expose it directly to the internet.

- `GET /api/model` returns the provider, main file size and SHA-256. With external ONNX tensor files the digest only covers the graph file.
- `POST /api/episode` accepts JSON such as `{"area":"gangnam","course":"crowd30","seed":13513}`. The simulator runs on the host and calls the resident model over loopback. The response contains commands, result, timing and model identity. Browser replay checks the result, elapsed time and distance. The P comparison runs locally. The service accepts two concurrent episodes and rejects overflow with HTTP 429. A worker has a 180 s wall-clock limit. There is no persistent job queue or automatic GPU scheduling.
- `POST /api/predict` accepts a JSON array of 29 numbers and returns `{"velocity":[v,w]}`. This is also the local interface used by the batch benchmark. The simulation waits for every command. A slow or invalid response can fail a run. There is no fallback controller.

### Observation contract

One float32 input [1,29] per 100 ms of simulated time, one float32 output [1,2]. See [features.js](features.js) for exact ray order. Features are goal bearing divided by π, distance capped at 3 m divided by 3, v/2, yaw rate/1.1, a front range and 24 sector minima clipped at 6 m and divided by 6. The model emits forward m/s and yaw rad/s. Only the actuator range [0,2] and [−1.1,1.1] and AntBot dynamics constrain the command. The neural path never calls the P controller, its intermediate waypoints, brake, yielding or arrival logic. The terminal test still measures arrival for both.

This interface covers navigation policies with the stated I/O. A larger ONNX file may use server-side external tensor data. An RGB or language-conditioned robot model needs its own observation adapter and action decoder. No camera-based VLA, physical robot, multi-GPU scheduler or public inference service has been tested.

## Train and reproduce

```sh
python -m pip install torch==2.6.0 onnx==1.17.0 numpy onnxruntime==1.22.1
node neural/collect.mjs
python neural/train.py
python neural/train.py --wide
cp out/compact.onnx out/compact.json out/wide.json neural/
node neural/benchmark.mjs
python neural/server.py out/wide.onnx
# In a second terminal from the repository root
node neural/benchmark.mjs --server
node neural/report.mjs
npm test
```

The final three commands regenerate reports and run checks. Keep the published preset and report together, or rerun the build after replacing the preset. Training saves PyTorch state dictionaries and ONNX graphs in out. The export compares 256 predictions with PyTorch. See [compact](compact.json) and [wide](wide.json) for exact architecture, validation errors, parity and hashes. Hardware and runtime differences can change retraining results.

**Training** used P-generated simulated data in Gwanghwamun only, with 500 episodes (seeds 13000–13099) and 75 validation episodes (13100–13114), five courses each. There were 45,132 training records and 7,193 validation records. An earlier pilot failed to stop reliably. After inspecting that pilot on other seeds, we added 18,000 synthetic near-goal targets and rescaled inputs. No evaluation district supplied training samples. The districts were seen during development, so this is a geographic transfer check with fresh seeds, not a blind evaluation. Compact trained for 58 epochs. Wide drew 16,384 samples per epoch for eight epochs as a serving stress test. This is not a controlled comparison of model size.

**Evaluation** used 16 m corridors in Gangnam, Hongdae and Yeouido, three pedestrian densities, a blind corner and a detour. Seeds 13500–13519 give 300 matched episodes per policy. Dynamics run at 60 Hz. Contact ends an episode. Arrival requires distance below 0.25 m and speed below 0.04 m/s within 35 s. The simplified planar benchmark uses simulated scans, terrain and disc contacts. Rendered imagery is for replay.

| Policy | Arrivals | Contacts | Timeouts |
| --- | ---: | ---: | ---: |
| P with assistance | 184 | 116 | 0 |
| Compact, browser runtime in Node | 142 | 116 | 42 |
| Wide, CPU server | 128 | 116 | 56 |

P has detour waypoints and braking rules. The networks receive only the final goal, motion and scan. Detours account for 40/42 and 49/56 timeouts. The results do not establish that more parameters improve control. Timing includes inference and local HTTP for Wide. Across 40,152 calls the median was 2.41 ms, p95 8.49 ms, p99 17.70 ms and maximum 271.15 ms. 19 exceeded 100 ms. Lockstep simulation does not evaluate stale commands or guarantee real-time performance.
