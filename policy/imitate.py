"""Fit a small local velocity policy from one or more ROAM demonstration runs."""
import argparse
import json
import math
from pathlib import Path

import numpy as np
from sklearn.neural_network import MLPRegressor

MAX_SPEED = {"leo": .4, "burger": .22, "waffle": .26, "toddler": .25, "g1": 1.1, "antbot": 2.0, "rover": 4.8, "humanoid": 2.5, "walk": 2.7, "bike": 8.7}


def examples(source):
    frames = [json.loads(line) for line in source.read_text(encoding="utf8").splitlines() if line.strip()]
    for i, f in enumerate(frames):
        if f.get("collision") or f.get("type") not in MAX_SPEED or "scan" not in f or "action" not in f or len(f["scan"]) != 120:
            continue
        v, w = f["action"]
        if v < 0 or not all(math.isfinite(a) for a in [v, w, *f["scan"]]):
            continue
        # For manual runs, use a future position along the driver's trace as a local target.
        x = f.get("obs")
        if not x:
            window = frames[i+1:i+241]
            if not window:
                continue
            previous, d = f, 0
            for g in window:
                if g["type"] != f["type"] or g["scene"] != f["scene"] or not 0 < g["t"]-previous["t"] <= .25:
                    d = 0
                    break
                previous = g
                dx, dz = f["x"]-g["x"], f["z"]-g["z"]
                d = math.hypot(dx, dz)
                if d >= 4.5:
                    break
            if d < .25 or d > 8:
                continue
            a = math.atan2(dx, dz)-f["yaw"]
            scan = f["scan"]
            x = [math.atan2(math.sin(a), math.cos(a))/math.pi, min(1, d/5),
                 min(1, min(scan[-5:]+scan[:6])/6), min(1, min(scan[6:26])/5),
                 min(1, min(scan[-25:-5])/5)]
        vmax = min(MAX_SPEED[f["type"]], 2.9 if f["scene"] == "factory" else 4.4)
        yield x, [min(1, v/vmax), float(np.clip(w/2.3, -1, 1))]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("logs", type=Path, nargs="+")
    parser.add_argument("-o", "--output", required=True, type=Path)
    args = parser.parse_args()
    rows = [row for p in args.logs for row in examples(p)]
    if len(rows) < 60:
        parser.error("Record longer demonstrations with forward motion and turns (at least 60 usable samples).")
    x, y = map(np.asarray, zip(*rows))
    net = MLPRegressor(hidden_layer_sizes=(32, 24), random_state=34, tol=1e-7,
                       max_iter=500, learning_rate_init=.003).fit(x, y)
    model = {"format":"roam-v1", "name":"ROAM-demo", "layers":[
        {"w":w.T.round(7).tolist(), "b":b.round(7).tolist(),
         "act":"relu" if i<2 else "linear"}
        for i,(w,b) in enumerate(zip(net.coefs_,net.intercepts_))
    ]}
    with args.output.open("x", encoding="utf8") as output:
        json.dump(model,output,separators=(",",":"))
    print(len(rows), "samples, training MAE:", np.mean(np.abs(net.predict(x)-y), axis=0))
    print("Use separate courses or seeds to evaluate. Training error does not measure navigation quality.")


if __name__ == "__main__":
    main()
