"""Run a simple goal-heading controller on either unobstructed start course."""
import argparse
import math
import numpy as np
from roam_env import RoamEnv


def act(obs):
    distance, forward, left = obs['goal']
    turn = np.clip(1.4 * math.atan2(left, forward), -1, 1)
    throttle = min(1.0, distance / 2) * max(0.0, float(forward))
    return np.array([throttle, turn], dtype=np.float32)


def rollout(env, seed):
    obs, info = env.reset(seed=seed)
    total = 0.
    while True:
        obs, reward, terminated, truncated, info = env.step(act(obs))
        total += reward
        if terminated or truncated:
            return total, info


if __name__ == '__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('--scenario',choices=['seoul','factory'],default='seoul')
    args.add_argument('--mode',choices=['rover','humanoid','walk','bike'],default='rover')
    args.add_argument('--seed',type=int,default=890)
    config=args.parse_args()
    with RoamEnv(scenario=config.scenario,mode=config.mode) as env:
        total, info=rollout(env,config.seed)
        print(config.scenario,config.mode,info['status'],
              f"time={info['sim_time_s']:.3f}s distance={info['distance_m']:.3f}m",
              f"contacts={info['contacts']} return={total:.3f}")
