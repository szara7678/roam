# 주행 기록을 ROS 2에서 재생하기

앱에서 한 장면의 주행을 기록한 뒤 JSONL로 저장하세요. 구역을 함께 내보냈다면 압축을 풀어 같은 장면의 `scene.json`을 준비하세요. 이 문서에서는 프로젝트 루트에서 실행하며, 예시 입력 이름은 `run.jsonl`과 `crop/scene.json`입니다.

## ROS 2를 설치한 경우

```sh
source /opt/ros/jazzy/setup.bash
python3 ros2/convert.py run.jsonl run_bag --scene crop/scene.json --engine native
ros2 bag info run_bag
```

Humble 환경이라면 첫 줄의 `jazzy`를 `humble`로 바꿔 주세요. `rosbag2_py`, SQLite3 저장 플러그인, `rclpy`, `sensor_msgs`, `nav_msgs`, `geometry_msgs`, `tf2_msgs`가 필요합니다. 변환 도중 ROS 노드를 생성하거나 토픽을 발행하지 않습니다. 결과 폴더가 이미 존재하면 덮어쓰지 않습니다.

## ROS 설치 없이 변환하기

Python 3.10 이상에서 다음 방법으로 SQLite3 rosbag2 파일을 만들 수 있습니다. 폴더 안에 `metadata.yaml`과 `.db3`가 생성됩니다.

```sh
python3 -m venv .venv-bag
. .venv-bag/bin/activate
python3 -m pip install rosbags==0.11.11
python3 ros2/convert.py run.jsonl run_bag --scene crop/scene.json --engine rosbags
python3 ros2/test_convert.py
```

`--engine`을 생략하면 `rosbag2_py`가 있을 때 네이티브 변환기를 선택하고, 없으면 `rosbags`를 사용합니다. 네이티브 변환 결과까지 독립적으로 읽어보려면 두 패키지를 같은 환경에서 사용할 수 있을 때 `ROAM_ENGINE=native python3 ros2/test_convert.py`를 실행하세요.

## 좌표 맞추기

내보낸 지도 파일이 없으면 `--scene crop/scene.json`을 생략하세요. 이때 원점은 광화문 지도 또는 실습장 중심입니다. 구역 중심을 직접 지정하려면 `--scene` 대신 `--cx 7 --cz -19`처럼 두 좌표를 m 단위로 넣으세요.

- 원본의 동쪽 x, 높이 y, 남쪽 z를 ROS 좌표 `(x − cx, cz − z, y)`로 바꿉니다. `scene.json`의 `frame.cx`와 `frame.cz`를 사용합니다.
- 원본에서 북쪽이 yaw 0이며 왼쪽 회전이 양수입니다. ROS는 동쪽에서 시작하므로 yaw에 π/2를 더합니다.
- 기록을 잘라내지 않고 전체 경로의 좌표를 변환합니다. 구역 밖의 관측이나 경로도 그대로 남습니다.
- 평면 이동을 가정합니다. 기울기와 센서 잡음, 휠 미끄러짐, 측위 오차 및 공분산을 실제 센서처럼 모델링하지 않았습니다.

## RViz에서 확인하기

재생은 토픽을 발행하므로 실제 로봇과 분리된 테스트 환경에서 진행하세요. 두 터미널 모두 동일한 ROS 2 환경을 불러온 후, 다른 장비가 쓰지 않는 동일한 테스트용 `ROS_DOMAIN_ID`를 설정하세요.

첫 번째 터미널에서 RViz를 열고 Fixed Frame을 `odom`으로 지정합니다. Add 메뉴에서 TF, LaserScan의 `/scan`, Odometry의 `/odom`을 추가하세요.

```sh
export ROS_DOMAIN_ID=76
rviz2 --ros-args -p use_sim_time:=true
```

두 번째 터미널에서 기록을 재생합니다.

```sh
export ROS_DOMAIN_ID=76
ros2 bag play run_bag --clock
```

| 토픽 | 메시지 | 기록 내용 |
| --- | --- | --- |
| `/tf` | `tf2_msgs/msg/TFMessage` | 매 프레임마다 odom → base_link와 base_link → laser 변환을 한 번에 기록 |
| `/odom` | `nav_msgs/msg/Odometry` | 시뮬레이션 위치·자세와 전진 속도·회전 각속도 |
| `/scan` | `sensor_msgs/msg/LaserScan` | 기체별 높이에서 전방 0°부터 반시계 방향으로 3° 간격, 마지막 357°까지 120개 거리 |
| `/action` | `geometry_msgs/msg/Twist` | 명령 속도 `linear.x`와 각속도 `angular.z`를 저장합니다. 실기 제어용 `/cmd_vel`과 분리했습니다. |
| `/joint_states` | `sensor_msgs/msg/JointState` | `jointPositionRad`가 있는 프레임의 관절 이름과 표시용 각도(rad) |

수평 라이다의 위치는 매 프레임 `laserHeightM`에서 읽어 `base_link → laser`의 z 변위로 기록합니다. 이 값은 로봇 기준 높이로, 지도 고도는 더하지 않습니다. 필드가 없는 이전 기록에는 0.42 m를 사용합니다. 합성 센서 높이는 Leo Rover 1.7이 0.268 m, TurtleBot3 Burger가 0.170 m, Waffle Pi가 0.122 m, ToddlerBot 2.0이 0.360 m입니다. [ZIP 변환기](CAMERA.md)는 하향 센서의 위치도 별도로 기록합니다.

30 m는 반사점 없음으로 처리해 `+inf`로 기록합니다. 모든 광선을 동시에 계산하므로 광선 간 시간 간격은 0입니다. 스캔 주기는 연속 프레임의 실제 기록 시각 차이로 계산합니다. 단일 프레임인 경우 0, 마지막 프레임은 직전 주기를 적용합니다. `t`는 초 단위의 시뮬레이션 시간입니다. 수집된 GPS, 충돌 횟수, 정책 입력 등 보조 정보는 원본 JSONL에 남습니다.

빈 줄, `#` 주석 줄, 메타데이터 객체는 생략합니다. 손상된 JSON, 시각 역행·중복, 범위를 벗어난 거리, 센서 배열 길이 오류는 중단하고 해당 줄을 표시합니다. 장면이나 시계가 바뀌는 경우 기록을 나누어 변환하세요.

## 표시용 관절 각도

v0.6은 공개 모델의 관절 이름과 화면에서 계산한 각도를 `jointPositionRad`에 저장합니다. `jointSource`는 `display-kinematics`, `modelFormat`은 바퀴형 로봇에 `URDF`, ToddlerBot에 `MJCF`입니다. 바퀴는 이동량과 회전량에 맞춰 돌고 휴머노이드는 보행 동작을 표시합니다. 실제 엔코더나 관절 동역학에서 얻은 값이 아닙니다.

- `name`과 `position`의 같은 인덱스가 한 쌍입니다. 기록 시각은 같은 프레임의 `/odom`과 맞춥니다. 속도와 토크는 추정하지 않으므로 `velocity`, `effort`는 빈 배열입니다.
- 관절 이름은 영문자 또는 밑줄로 시작하고 이후에는 영문자, 숫자, 밑줄, 마침표, 콜론, 하이픈이 허용됩니다. 빈 객체와 유한한 숫자가 아닌 각도는 거부합니다.
- 각도가 누락된 행에는 메시지를 추가하지 않습니다. 전체 기록에 해당 필드가 없으면 기존 네 토픽만 만듭니다. 관절 운동을 재생하려면 뷰어에 같은 이름의 관절과 모델이 필요합니다. 변환기는 로봇 링크 전체의 TF를 만들지 않습니다.

## 검증 범위와 참고 자료

v0.6 가상 실습장에서 기체별 10개 프레임을 생성했습니다. Leo Rover 4개, Burger와 Waffle Pi 각각 2개, ToddlerBot 44개 관절의 이름·각도·시각을 JSONL과 ZIP 두 경로로 변환한 뒤 `rosbags`에서 다시 읽었습니다. 80개 관절 메시지가 원본과 일치했습니다.

동봉한 `test_convert.py`가 시각, 좌표, 방향, 레이저, 명령, 잘못된 입력과 파일 보호를 검사합니다. 네 기체의 합성 프레임과 두 센서의 높이가 서로 다른 시험 프레임을 JSONL 및 ZIP으로 변환한 뒤 저장된 센서 좌표를 대조합니다. 개발 환경에서 `rosbags` 변환기로 서울과 실습장 시뮬레이션 각각 20프레임을 변환한 후 160개 메시지를 역직렬화하여 기록과 대조했습니다. 이 환경에는 ROS 2가 없어 네이티브 작성기, 실제 ROS 2 플레이어와 RViz의 동작은 확인하지 못했습니다.

- [ROS 2 LaserScan 메시지 정의](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/LaserScan.msg)
- [ROS 2 Odometry 메시지 정의](https://github.com/ros2/common_interfaces/blob/jazzy/nav_msgs/msg/Odometry.msg)
- [Rosbags 읽기와 쓰기](https://ternaris.gitlab.io/rosbags/topics/rosbag2.html)
- 서울 지도 데이터 © OpenStreetMap contributors · [저작권 표시](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
