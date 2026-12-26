# Python에서 로봇 주행 실험하기

Gymnasium 환경 하나를 열면 Node 프로세스 하나가 실행됩니다. Python이 액션을 보내면 브라우저에서 쓰는 `sim.js`가 Rapier 물리를 계산하고 관측을 돌려줍니다. 화면을 그리지 않으므로 브라우저나 GPU가 필요하지 않습니다. 현재 어댑터는 이 프로젝트의 원통형 충돌체와 주행 모델을 사용합니다. 실제 로봇의 관절 토크나 바퀴 접촉을 제어하려면 기체 모델과 별도 제어 환경이 필요합니다.

## 설치와 실행

Node 24와 Python 3.12에서 확인했습니다. `sim.js`와 `package.json`이 있는 폴더에서 시작합니다. 아래 예시는 macOS와 Linux의 셸 기준입니다.

```sh
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r gym/requirements.txt
python gym/example.py --scenario seoul --mode burger --seed 890
python gym/example.py --scenario factory --mode walk
python gym/test_env.py
```

Node 실행 파일을 찾지 못하면 환경변수 `ROAM_NODE`에 실행 파일의 절대 경로를 지정합니다. 설치 후에는 네트워크를 사용하지 않습니다. Rapier 초기화 시 호환 라이브러리의 사용 중단 경고가 표준 오류에 한 번 나타날 수 있습니다.

## 직접 제어하기

다음 코드는 `gym/` 폴더 안의 Python 파일에서 실행합니다. 제어기 예시는 목표 방향과 남은 거리에 따라 회전과 전진 속도를 정합니다. 물체 회피 기능은 없으므로 혼잡한 장면에는 별도 정책이 필요합니다.

```python
from roam_env import RoamEnv
from example import act

with RoamEnv('factory', mode='leo', crowd=0) as env:
    obs, info = env.reset(seed=890, options={
        'goal_xz': [0, -8],
        'yaw_jitter_deg': 25,
    })
    while True:
        obs, reward, terminated, truncated, info = env.step(act(obs))
        if terminated or truncated:
            print(info['status'], info['distance_m'])
            break
```

| 장면 | 출발 (x, z) | 초기 방향 | 기본 목표 (x, z) |
|---|---|---|---|
| `seoul` | (7, −15) | 동쪽 | (47, −15) 세종대로 건너편 |
| `factory` | (0, 14) | 북쪽 | (0, −14) 물류 실습장 중앙 통로 |

단위는 m이며 +x는 동쪽, +z는 남쪽입니다. 지도 ZIP의 ENU 좌표와 다릅니다. `crowd`는 보행자 수로 기본값 0, 최댓값 45입니다. 광장의 차량은 기본 설정으로 계속 움직입니다.

### 기체와 에피소드 길이

| `mode` | 기체 | 시뮬레이션 최고 속도 | 두 합성 라이다의 높이 | 기본 `max_steps` |
|---|---|---:|---:|---:|
| `leo` | Leo Rover 1.7 | 0.40 m/s | 0.268 m | 2400 |
| `burger` | TurtleBot3 Burger | 0.22 m/s | 0.170 m | 2400 |
| `waffle` | TurtleBot3 Waffle Pi | 0.26 m/s | 0.122 m | 2400 |
| `toddler` | ToddlerBot 2.0 | 0.25 m/s | 0.360 m | 2400 |
| `rover`, `humanoid`, `walk`, `bike` | 기존 모드 | 모드별 상이 | 0.420 m | 400 |

`mode`를 생략하면 기존 `rover`를 사용합니다. 센서 높이는 차량 바닥 원점 기준이며 시뮬레이션을 위한 설정값입니다. 실제 기체의 센서 유무와 위치는 별도로 확인하세요. 새 기체에서는 세종대로 40 m를 주행할 시간을 확보하기 위해 기본 240초를 허용합니다. `max_steps`를 직접 지정하면 해당 값이 우선합니다.

`reset(seed=...)`은 물리 세계를 새로 만들고 Node 프로세스는 재사용합니다. 입력 시드의 하위 32비트를 보행자 시뮬레이션에 사용합니다. 두 가지 선택 사항을 `options`로 지정할 수 있습니다.

- `goal_xz`는 고정 장애물과 겹치지 않는 영역 안의 목표입니다. 시작점에서 0.72 m보다 멀어야 합니다. 동적 장애물, 로봇 폭, 경로 연결 여부는 직접 확인하세요.
- `yaw_jitter_deg`는 시작 방향을 좌우로 무작위 변경하는 최대 각도입니다. 0~180도 범위이며 기본값은 0입니다. 같은 시드와 설정으로 재현할 수 있습니다. 보행자가 없고 방향 변화가 0이면 시드에 따른 장면 차이가 없을 수 있습니다.

## 액션, 관측과 보상

`step([throttle, turn])`의 각 성분은 −1~1 범위입니다. 양수는 각각 전진과 좌회전입니다. 제어 주기는 10 Hz입니다. 매번 60 Hz 물리 계산을 최대 6번 진행하며 각 물리 단계에서 충돌과 도착을 검사합니다.

| 관측 이름 | float32 개수 | 값 |
|---|---:|---|
| `goal` | 3 | 남은 수평거리(m), 방향 오차의 cos, sin. 목표가 왼쪽이면 sin이 양수 |
| `motion` | 3 | 부호 있는 속도(m/s), 각속도(rad/s), 진행 방향 경사(%) |
| `lidar` | 120 | 수평 라이다 거리(m), 최대 30 m |
| `ground_lidar` | 120 | 6° 하향 라이다 빗거리(m), 최대 12 m |

두 센서는 정면을 시작으로 왼쪽으로 3°씩 회전합니다. `info['mode']`와 `info['robot']`으로 기체를 구분합니다. 기존 모드의 `robot`은 `None`입니다. `laser_height_m`과 `ground_laser_height_m`은 수평 및 하향 라이다 높이입니다. `info`에는 시뮬레이션 시간, 위치와 방향, 목표, 이동거리, 접촉 횟수, 노면과 `ground_labels`가 있습니다. 라벨은 시뮬레이터의 정답으로 기본 정책 관측에 포함되지 않습니다. [지형과 센서 설명](../elevation/README.md)을 참고하세요.

매 단계 보상은 이전 목표 거리에서 새 목표 거리를 뺀 값에서 0.01과 0.002 × turn²을 차감합니다. 기존 실험과 비교할 수 있도록 Gym에서는 기체 크기에 관계없이 목표까지 수평거리 0.72 m 이내 도착 시 10점을 더하고, 충돌이나 수면 진입 시 5점을 뺍니다. 같은 물리 단계에서 두 조건을 만족하면 충돌을 우선합니다. 도착과 충돌은 `terminated=True`로 끝납니다. 제한 시간에 이르면 `truncated=True`입니다. `info['status']` 값은 `running`, `success`, `collision`, `timeout` 중 하나입니다.

반복 학습에서는 같은 환경의 `reset()`을 호출합니다. 병렬 실행 시 각 작업 프로세스 안에서 별도 환경을 만들고 종료할 때 `close()`를 호출하거나 `with`를 사용합니다. 프로세스 간에는 표준 입출력으로 줄마다 JSON 한 건씩 교환합니다. 서버나 네트워크 포트가 필요하지 않습니다.

## 재현 검사

`test_env.py`는 Gymnasium의 `check_env`를 두 장면에 적용합니다. 동일 시드 재현, 보행자 변화, 한 프로세스 재사용, 잘못된 입력 거부, 충돌 종료, 기체별 센서 높이, 시간 제한과 8개 모드의 목표 도달을 검사합니다. 아래는 기본 목표, 보행자 0명, 시드 890, 예시 제어기로 실행한 시뮬레이션 시간입니다. 네 로봇 프로필은 두 코스 모두 접촉 없이 목표에 도달했습니다. 학습 정책의 일반화 성능은 별도 평가가 필요합니다.

| 장면 | Leo Rover | Burger | Waffle Pi | ToddlerBot |
|---|---:|---:|---:|---:|
| 세종대로 횡단 | 100.017초 | 181.383초 | 153.650초 | 159.750초 |
| 물류 실습장 | 70.333초 | 127.767초 | 108.133초 | 112.450초 |

| 장면 | 도보 | 자전거 | 기존 로버 | 기존 휴머노이드 |
|---|---:|---:|---:|---:|
| 세종대로 횡단 | 14.950초 | 5.233초 | 8.650초 | 16.133초 |
| 물류 실습장 | 10.767초 | 3.983초 | 6.233초 | 11.600초 |
