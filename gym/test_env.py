"""Exercise Gymnasium contracts and the real Node worker, without a browser."""
from gymnasium.error import ResetNeeded
from gymnasium.utils.env_checker import check_env
import numpy as np

from example import rollout
from roam_env import RoamEnv


def verify_repeatability():
    with RoamEnv(crowd=14) as env:
        check_env(env, skip_render_check=True)
        worker = env._proc

        def replay(seed):
            obs, info = env.reset(seed=seed)
            for _ in range(6):
                obs, _, term, trunc, info = env.step([0, 0])
                assert not (term or trunc)
            return obs, info

        obs1, info1 = replay(890)
        obs2, info2 = replay(890)
        obs3, _ = replay(891)
        assert env._proc is worker and worker.poll() is None
        assert info1 == info2 and info1['crowd'] == 14
        assert len(info1['ground_labels']) == 120
        assert all(np.array_equal(obs1[k], obs2[k]) for k in obs1)
        assert not np.array_equal(obs1['lidar'], obs3['lidar'])
        print('PASS seoul check_env, seeding, pedestrian motion and persistent worker')
    assert worker.poll() == 0
    env.close()


def verify_endings():
    with RoamEnv('factory') as env:
        check_env(env, skip_render_check=True)
        env.reset(seed=890)
        for _ in range(40):
            _, reward, term, trunc, info = env.step([-1, 0])
            if term or trunc:
                break
        assert term and not trunc and info['status'] == 'collision'
        assert info['contacts'] == 1 and reward < -4
        options = {'goal_xz': [0, -8], 'yaw_jitter_deg': 25}
        obs, first = env.reset(seed=890, options=options)
        assert obs['goal'][0] == 22 and abs(obs['goal'][2]) > .001
        assert first == env.reset(seed=890, options=options)[1]
        assert first['pose'][3] != env.reset(seed=891, options=options)[1]['pose'][3]
        print('PASS factory check_env, collision termination, goal and yaw options')
    with RoamEnv('factory', max_steps=1) as env:
        env.reset(seed=890)
        for bad in ([2, 0], [0, np.nan], [0]):
            try:
                env.step(bad)
            except ValueError:
                continue
            raise AssertionError('invalid action accepted')
        _, reward, term, trunc, info = env.step([0, 0])
        assert not term and trunc and info['status'] == 'timeout'
        assert abs(reward + .01) < 1e-4
        try:
            env.step([0, 0])
        except ResetNeeded:
            pass
        else:
            raise AssertionError('accepted action after truncation')
        print('PASS invalid actions, timeout and reset requirement')


def verify_goals():
    for scenario in ('seoul', 'factory'):
        for mode in ('walk', 'bike', 'rover', 'humanoid'):
            with RoamEnv(scenario, mode) as env:
                total, info = rollout(env, seed=890)
                assert info['is_success'] and info['contacts'] == 0
                assert info['distance_m'] <= .72 and total > 0
                print(scenario, mode, info['status'],
                      f"time={info['sim_time_s']:.3f}s distance={info['distance_m']:.3f}m",
                      f"contacts={info['contacts']} return={total:.3f}")


if __name__ == '__main__':
    verify_repeatability()
    verify_endings()
    verify_goals()
    print('PASS 8/8 rollouts')
