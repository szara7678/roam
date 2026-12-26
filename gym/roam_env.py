"""Headless Gymnasium adapter to the project's existing Sim and Rapier world."""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import weakref

import gymnasium as gym
from gymnasium import spaces
import numpy as np


# At 0.22 m/s the 40 m course takes the Burger about three simulated minutes.
# Preserve the original timeout for legacy modes and explicit caller limits.
PROFILE_MODES = ('leo', 'burger', 'waffle', 'toddler')
MODES = PROFILE_MODES + ('rover', 'humanoid', 'walk', 'bike')


def _shutdown(proc):
    """An EOF tells the worker to free its world and exit cleanly."""
    try:
        proc.stdin.close()
    except (BrokenPipeError, OSError):
        pass
    try:
        proc.wait(timeout=3)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()
    proc.stdout.close()


class RoamEnv(gym.Env):
    """Control a ROAM body at 10 Hz. Create separate instances for parallel runs."""

    metadata = {'render_modes': []}

    def __init__(self, scenario='seoul', mode='rover', crowd=0, max_steps=None):
        super().__init__()
        if scenario not in ('seoul', 'factory'):
            raise ValueError('scenario must be seoul or factory')
        if mode not in MODES:
            raise ValueError('invalid mode')
        if max_steps is None:
            max_steps = 2400 if mode in PROFILE_MODES else 400
        if type(max_steps) is not int or max_steps < 1:
            raise ValueError('max_steps must be a positive integer')
        if type(crowd) is not int or not 0 <= crowd <= 45:
            raise ValueError('crowd must be an integer from 0 to 45')
        self.scenario, self.mode = scenario, mode
        self.crowd, self.max_steps = crowd, max_steps
        self._proc = None
        self._needs_reset = True
        self.action_space = spaces.Box(-1, 1, (2,), dtype=np.float32)
        self.observation_space = spaces.Dict({
            'goal': spaces.Box(np.array([0, -1, -1], np.float32),
                               np.array([2000, 1, 1], np.float32)),
            'motion': spaces.Box(-1e4, 1e4, (3,), dtype=np.float32),
            'lidar': spaces.Box(0, 30, (120,), dtype=np.float32),
            'ground_lidar': spaces.Box(0, 12, (120,), dtype=np.float32),
        })

    def _request(self, **request):
        proc = self._proc
        try:
            proc.stdin.write(json.dumps(request, allow_nan=False) + '\n')
            proc.stdin.flush()
            line = proc.stdout.readline()
            if not line:
                raise RuntimeError('Node exited. Check Node 24 and npm ci in the project root.')
            reply = json.loads(line)
            if 'error' in reply:
                raise RuntimeError(reply['error'])
            obs = {k: np.asarray(v, dtype=np.float32) for k, v in reply['observation'].items()}
            if not self.observation_space.contains(obs):
                raise RuntimeError('Unexpected simulation observation')
        except Exception:
            self.close()
            raise
        info = reply['info']
        info['sim_seed'] = self._sim_seed
        return obs, info

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        self._sim_seed = (int(seed) & 0xffffffff if seed is not None else
                          int(self.np_random.integers(0, 2**32)))
        options = options or {}
        jitter = float(options.get('yaw_jitter_deg', 0))
        if not 0 <= jitter <= 180:
            raise ValueError('yaw_jitter_deg must be between 0 and 180')
        offset = float(np.deg2rad(self.np_random.uniform(-jitter, jitter))) if jitter else 0.
        target = options.get('goal_xz')
        if target is not None:
            target = np.asarray(target, dtype=np.float64)
            if target.shape != (2,) or not np.isfinite(target).all():
                raise ValueError('goal_xz must contain two finite coordinates')
            target = target.tolist()
        if self._proc is None:
            script = Path(__file__).resolve().with_name('worker.mjs')
            self._proc = subprocess.Popen(
                [os.environ.get('ROAM_NODE', 'node'), str(script)],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                encoding='utf-8', bufsize=1,
            )
            self._finalizer = weakref.finalize(self, _shutdown, self._proc)
        obs, info = self._request(op='reset', scenario=self.scenario, mode=self.mode,
                                  crowd=self.crowd, seed=self._sim_seed, target=target, offset=offset)
        self._distance = info['distance_m']
        self._steps = 0
        self._needs_reset = False
        return obs, info

    def step(self, action):
        if self._needs_reset:
            raise gym.error.ResetNeeded('Call reset() before step().')
        action = np.asarray(action, dtype=np.float32)
        if not self.action_space.contains(action):
            raise ValueError('Expected [throttle, turn] in [-1,1].')
        obs, info = self._request(op='step', action=action.tolist())
        self._steps += 1
        progress = self._distance - info['distance_m']
        self._distance = info['distance_m']
        terminated = info['status'] != 'running'
        truncated = not terminated and self._steps >= self.max_steps
        if truncated:
            info['status'] = 'timeout'
        self._needs_reset = terminated or truncated
        reward = progress - .01 - .002 * float(action[1])**2
        if terminated:
            reward += 10.0 if info['is_success'] else -5.0
        return obs, reward, terminated, truncated, info

    def close(self):
        if self._proc is not None:
            self._finalizer()
            self._proc = None
        self._needs_reset = True
