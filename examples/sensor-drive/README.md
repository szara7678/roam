# Reproduce the sensor film

[Run the exercise in the browser](https://szara7678.github.io/roam/?example=antbot) or reproduce it locally.

Use Node 24 at the repository root.

```sh
npm ci
node examples/sensor-drive/reproduce.mjs sensor-run
```

Choose a new output directory. The script writes the scripted demonstration at 10 Hz to `drive.jsonl`, the fitted behavior cloning model to `model.json`, the simulated state at 30 Hz to `test.json` and the [trial outcome](result.json) to `result.json`. It runs the simulator without rendering the video.

The same-scene test uses seed 890 and 12 simulated pedestrians. It is a functional example with the existing route planner and speed limits. The policy uses a local target and LiDAR features. RGB, depth and class labels in the [film](https://szara7678.github.io/roam/film.html?cut=learn60) are synchronized observations, captured separately in the offline renderer. They are not training inputs for this policy. No physical robot logs are used.
