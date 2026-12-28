# ROAM · Open-source robot navigation simulator

**[Launch the simulator ↗](https://szara7678.github.io/roam/)**　·　[Watch the 60-second film](https://szara7678.github.io/roam/film.html)　·　[Compare models](https://szara7678.github.io/roam/demo.html)　·　[한국어](README.ko.md)　·　[日本語](README.ja.md)

**v1.3.1** · [Daegu ↗](https://szara7678.github.io/roam/?region=daegu&lang=en) · [Seongju ↗](https://szara7678.github.io/roam/?region=seongju&lang=en) · [8 AntBot routes](https://szara7678.github.io/roam/neural.html?area=daegu&lang=en&seed=14500) · [CSV](reports/regions.csv)

[9 districts and counties in Daegu and 10 towns and townships in Seongju. Building and crossing data are sparse in Seongju.](regions/README.md)

**Train and test navigation models on maps of Seoul, Daegu and Seongju.** Pick a starting point, choose one of six robot profiles and set up a route. Change the light, wet the pavement or put a barrier in the way. Record simulated sensor data, train a model from your driving and see how it performs when the scene changes. The public demos run in your browser. PyTorch training and private server inference run on your own machine.

## v1.3 · Drive with an ONNX policy

**[Try Neural Lab](https://szara7678.github.io/roam/neural.html)** · [Run your own ONNX file or private server](neural/README.md) · [Download the 900-run table](reports/v13.csv)

Compare an AntBot controller with a PyTorch policy trained on simulated demonstrations in Gwanghwamun. Select a district, change pedestrian traffic, replay either drive and inspect the sensor inputs. The public lab runs the compact network in your browser. The local build adds a file picker and a private backend for larger checkpoints.

| Policy | Arrived | Contact | Timeout |
| --- | ---: | ---: | ---: |
| Assisted controller | 184 / 300 | 116 | 0 |
| Compact · 28,738 parameters | 142 / 300 | 116 | 42 |
| Wide · 16,912,386 parameters · CPU server | 128 / 300 | 116 | 56 |

Both neural policies drive without controller assistance. The existing controller has an advantage on detours because it receives intermediate waypoints. [Read the training protocol and limitations](neural/README.md#train-and-reproduce).

[![Six simulated robot profiles in Gwanghwamun Plaza. Watch the ROAM film.](docs/watch.jpg)](https://szara7678.github.io/roam/film.html)

*The lineup shows the six available profiles together. You drive one robot at a time.*

## Build your own experiment

| Set the scene | Collect data and train | Test performance |
| --- | --- | --- |
| [![Aerial view of Gwanghwamun Plaza](docs/plaza.jpg)](https://szara7678.github.io/roam/) | [![Recording a demonstration among obstacles](docs/record.jpg)](https://szara7678.github.io/roam/tour.html) | [![Synchronized sensors and live telemetry](docs/sensor-drive.jpg)](https://szara7678.github.io/roam/results.html) |
| Explore Seoul’s 25 districts. Place pedestrians and obstacles, adjust crowd density or change traffic in Gwanghwamun. | Record poses, steering, speed and LiDAR. Capture RGB, depth and semantic labels. Train a navigation model and export its weights. | Set a goal and check arrival time, distance and contacts. Explore 10,000 recorded trials across four locations and five policies. |
| [Open the map](https://szara7678.github.io/roam/) | [Watch the tutorial](https://szara7678.github.io/roam/tour.html) | [Explore the results](https://szara7678.github.io/roam/results.html) |

**Choose a robot**　Leo Rover 1.7 · TurtleBot3 Burger · TurtleBot3 Waffle Pi · ToddlerBot 2.0 · Unitree G1 · ROBOTIS AI AntBot

Each profile has its own dimensions, motion limits and sensor positions. The humanoid profiles simulate navigation at the base level. They do not train joint-level walking policies.

**Open in [English](https://szara7678.github.io/roam/?lang=en) · [한국어](https://szara7678.github.io/roam/?lang=ko) · [日本語](https://szara7678.github.io/roam/?lang=ja)**

English is the default. Use the language menu in the header to switch without interrupting a drive or recording. The simulator remembers your choice in this browser when storage is available. A link with `?lang=en`, `?lang=ko` or `?lang=ja` overrides that preference. You can search for districts and stations in any of the three languages.

For the full simulator, use a desktop with WebGL 2, a keyboard and a mouse. The tutorial shows the original Korean interface.

## Drive and train your own model

| Step | What to do |
| --- | --- |
| 01 · Choose a site | Open **Region map** and choose a point on the map. Try Gwanghwamun Plaza in Jongno. |
| 02 · Switch robots | Open **Robots** and choose a rover, delivery robot or humanoid profile. |
| 03 · Set the scene | Use **Place** to add pedestrians or barriers. Open **Light and weather** to try a different time of day or a wet street. |
| 04 · Demonstrate | Open **Record** and select **Start recording**. Drive with **W A S D** for at least 20 simulated seconds, including gentle turns. Stop with **Stop recording**. |
| 05 · Train | Click **Train on this recording**. ROAM fits a small behavioral clone to the recorded commands and selects it for navigation. |
| 06 · Test | Choose a destination on the ground. Check the outcome, change one obstacle and repeat. |

The clone uses local goal and LiDAR features. Camera frames are optional sensor data. Keep the tab open or export your data before reloading. Robot motion and city geometry are approximations. A simulated arrival does not establish field performance.

### [Example · Train and test AntBot in the browser](https://szara7678.github.io/roam/?example=antbot)

1. **Record a demonstration.** Let AntBot drive for 22 simulated seconds. Save 220 frames of controls, poses and LiDAR readings as JSONL.
2. **Train ROAM-MyDrive.** Fit a navigation model in your browser using the 209 usable samples. Download the learned weights as JSON.
3. **Test ROAM-MyDrive.** Run the policy from the original start. Then choose **Test ROAM-RL on this route** to reset the scene and compare both results.

[Reproduce the filmed test in Node](examples/sensor-drive). This scripted example uses the same simulated scene for training and testing. It demonstrates the workflow without measuring generalization to new environments or physical robots.

### [Watch the 59-second browser tutorial](https://szara7678.github.io/roam/tour.html)

In Gwanghwamun Plaza, the 36.6-second keyboard demonstration included one contact. Of 366 frames, 257 were usable for training. After a reset, the learned policy drove 18.93 m in 24.15 simulated seconds with zero collisions, stopping 0.21 m from the goal. This is a single run. [Inspect the exported result](docs/live-result.json).

The tutorial uses frames captured on the public site. Click markers and bilingual captions were added in editing. Time is compressed and capture intervals vary.

## [Compare two recorded runs](https://szara7678.github.io/roam/demo.html)

**No account, installation or local GPU setup required for the comparison.** Both panels share a simulation clock. Drag the timeline, click the speed chart or switch to half speed. Each side freezes when the robot makes contact or reaches its goal.

| Gwanghwamun · 60 pedestrians | ROAM-RL | ROAM-Fusion |
| :--- | ---: | ---: |
| [Wet pavement · 9 kg · seed 12156](https://szara7678.github.io/roam/demo.html?seed=12156) | Contact at 6.83 s | Arrived in 11.82 s |
| [Dry pavement · 2 kg · seed 12106](https://szara7678.github.io/roam/demo.html?seed=12106) | Arrived in 8.93 s | Contact at 7.05 s |

These examples were selected because the outcomes reverse. The pedestrian paths and payload also change between seeds. Use **Replay in 3D** to change the camera, or [inspect all 10,000 trials](https://szara7678.github.io/roam/results.html). The simulator, comparison viewer, analytics, replays, sensor lab and splat viewer share the language menu.

## What you can do

| Task | Tools |
| --- | --- |
| Explore a city | Walk, cycle or drive a robot. Place obstacles, add up to 100 pedestrians and adjust traffic at Gwanghwamun. |
| Test a robot | Select Leo Rover 1.7, TurtleBot3 Burger or Waffle Pi, ToddlerBot 2.0, Unitree G1 or ROBOTIS AI AntBot. Each profile has its own dimensions, speed limits and sensor positions. |
| Capture simulated observations | [RGB, optical depth, labels and LiDAR](ros2/CAMERA.md) · [AntBot IMU, GNSS and wheel encoders](docs/ant09.md) |
| Train a controller | [Python Gymnasium environment](gym/README.md) · [ONNX policy interface](policy/ONNX.md) · [Fusion training code](policy/trainFusion12.mjs) |
| Export a local scene | [Gazebo SDF, Isaac Sim USDA and Nav2](export-support/README.md) · [Elevation data](elevation/README.md) |
| Explore indoor reconstruction | [RGB-D fusion](indoor/README.md) · [Video with known camera poses](video/README.md) |

![Rendered street and aligned sensor outputs](docs/preview.jpg)

## Does the learned brake help?

Fusion adds a speed cap to ROAM-RL. We trained the cap on 3,721 synthetic RGB-D and LiDAR observations from 80 Gwanghwamun runs. We kept its weights fixed for all four locations.

**4 routes × 5 scenarios × 100 seeds × 5 policies = 10,000 simulated runs.** Each route is about 16 m long. Scenarios include 30, 60 or 100 pedestrians, a blind crossing and a blocked path. An arrival requires stopping at the goal within 35 seconds without contact.

| Policy | Arrivals | Contacts | Timeouts | Arrival rate | Mean arrival time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Path follower (P) | 1,243 | 757 | 0 | 62.15% | 10.31 s |
| ROAM-BC | 1,232 | 741 | 27 | 61.60% | 11.46 s |
| ROAM-DAgger | 1,237 | 762 | 1 | 61.85% | 10.33 s |
| ROAM-RL | 1,237 | 760 | 3 | 61.85% | 10.30 s |
| ROAM-Fusion | 1,244 | 753 | 3 | 62.20% | 10.41 s |

Of 2,000 paired trials, only Fusion arrived in 38 and only RL arrived in 31. The estimated difference of **+0.35 percentage points** has an approximate 95% interval of **−0.46 to +1.16**. The evidence does not establish a reliable advantage. In 312 of the 753 Fusion contacts the robot was moving below 0.1 m/s. Scripted pedestrians do not yield.

**Download the data**　 [Gwanghwamun](reports/v12-gwanghwamun.csv) · [Gangnam](reports/v12-gangnam.csv) · [Hongdae](reports/v12-hongdae.csv) · [Yeouido](reports/v12-yeouido.csv) · [Summary JSON](reports/v12.json) · [Failure analysis](reports/v12.md)

## Run locally

Use Node.js 24. Python 3.12 is optional for the training and reconstruction tools.

```sh
git clone https://github.com/szara7678/roam.git
cd roam
npm ci
npm run build
npm test
```

Open `dist/demo.html` for the comparison, `dist/index.html` to drive or `dist/results.html` to analyze the trials. Keep the output directory together for offline use.

| Control | Action |
| --- | --- |
| Robots | Choose a robot |
| Test | Set a destination or compare controllers |
| Record | Record camera and sensor observations |
| Replay in 3D | Replay the selected trial in 3D |

### Reproduce the AntBot benchmark

```sh
node policy/test12.mjs
node policy/benchmark12.mjs
```

The second command runs four workers and overwrites the v1.2 reports. [Experimental design](policy/ANTBOT12.md) · [Sensor ablations](docs/sensor12.md) · [Replay format](showcase/README.md)

### Scope and roadmap

- **Free driving** uses Rapier 3D and simplified collision bodies. Robot profiles approximate navigation. They do not simulate joint-level walking balance.
- **The AntBot benchmark** uses 60 Hz planar dynamics, circular contacts, a 48 × 24 synthetic RGB-D camera and 120 LiDAR rays. The detailed 3D view replays those trajectories. The separate browser camera runs at 320 × 180.
- **Next experiments** include importing field logs for closed-loop re-simulation, comparing results with Isaac Sim and testing more robot profiles. Real-robot safety and transfer performance remain unverified.

## Contribute

[Open an issue](https://github.com/szara7678/roam/issues) with a location, scenario, seed, policy and observed result. Reproducible failures, additional maps and controller adapters are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before sharing data. [Previous versions and Korean documentation](README.ko.md).

## License and attribution

Original code is [MIT licensed](LICENSE). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. See [map data](citydata/README.md), [elevation](elevation/README.md) and [third-party notices](NOTICES.txt) for separate terms.

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
https://doi.org/10.5270/ESA-c5d3d65

