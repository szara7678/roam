# ROAM 카메라와 라이다를 ROS 2 bag으로 변환하기

앱에서 영상 기록을 켜고 주행을 녹화한 뒤 `ROAM_dataset.zip`으로 저장합니다. 현재 관측 한 장을 저장한 `ROAM_frame.zip`도 같은 방식으로 변환할 수 있습니다. 압축을 풀 필요가 없습니다.

## 빠른 시작

프로젝트 루트에서 다음 명령을 실행합니다. 변환에만 사용하는 Python 가상 환경입니다. 웹 앱을 실행하는 사람은 설치할 필요가 없습니다. Python 3.10 이상을 사용하세요.

```sh
python3 -m venv .venv-camera
. .venv-camera/bin/activate
python -m pip install rosbags==0.11.11 Pillow
python ros2/camera_bag.py ROAM_dataset.zip drive_bag --verify
```

`drive_bag/`에 `metadata.yaml`, `bag.db3`, `roam_sensors.json`이 생깁니다. 마지막 파일에는 원본 센서 설명과 영상 클래스 목록, 포인트 라벨, 좌표 원점, 토픽별 메시지 수가 들어 있습니다. 기존 폴더는 덮어쓰지 않습니다. 변환기는 ROS 노드를 시작하거나 메시지를 발행하지 않습니다.

`--verify`를 지정하면 저장한 bag을 다시 열어 모든 CDR 메시지를 읽고, 토픽별 개수와 순서, 기록 시각과 데이터의 CRC32, 메시지 헤더의 시각을 확인합니다. 센서의 물리적 정확도를 평가하는 검사는 별도로 진행해야 합니다.

ROS 2 환경에서 `ros2 bag info drive_bag`으로 토픽을 확인할 수 있습니다. 재생할 때는 실제 로봇과 분리한 테스트 환경을 사용하세요. RViz의 기준 프레임은 `odom`입니다. 재생 환경은 [기본 주행 변환기 안내](README.md)를 참고하세요.

## 지도와 원점 맞추기

같은 구역에서 내보낸 지도와 함께 쓸 때는 지도 ZIP의 `scene.json`을 지정합니다. 직접 구역 중심을 지정하려면 `--cx`와 `--cz`를 사용합니다. 아래 두 명령은 각각 별도의 예입니다.

```sh
python ros2/camera_bag.py ROAM_dataset.zip crop_bag --scene crop/scene.json --verify
python ros2/camera_bag.py ROAM_frame.zip frame_bag --cx 8.5 --cz -9.95 --verify
```

기본 원점은 시뮬레이터의 x = 0, z = 0입니다. 동쪽 x, 높이 y, 남쪽 z를 ROS의 동쪽·북쪽·위쪽 좌표 `(x − cx, cz − z, y)`로 바꿉니다. 원점을 바꿔도 기록을 자르지 않습니다. 기본 네 토픽의 좌표와 동작은 `convert.py`를 그대로 사용합니다.

## 토픽과 동기화

| 토픽 | ROS 2 메시지 | 기록 내용 |
| --- | --- | --- |
| `/tf` | `tf2_msgs/TFMessage` | `odom → base_link`와 센서별 변환 |
| `/odom` | `nav_msgs/Odometry` | 위치, 평면 자세, 속도 |
| `/scan` | `sensor_msgs/LaserScan` | 수평 라이다 120개 방향, 30 m 미검출은 +∞ |
| `/action` | `geometry_msgs/Twist` | 기록된 선속도와 각속도 명령 |
| `/joint_states` | `sensor_msgs/JointState` | `jointPositionRad`가 있는 행의 표시용 관절 각도(rad) |
| `/ground_lidar/points` | `sensor_msgs/PointCloud2` | 아래로 기울어진 라이다의 3차원 좌표와 라벨 |
| `/camera/rgb/image_raw` | `sensor_msgs/Image` | JPEG를 해제한 rgb8 영상 |
| `/camera/depth/image_raw` | `sensor_msgs/Image` | 16UC1, 광축 방향 깊이, mm |
| `/camera/semantic/image_raw` | `sensor_msgs/Image` | mono8, 픽셀마다 클래스 ID 한 개 |
| `/camera/camera_info` | `sensor_msgs/CameraInfo` | 보정 행렬 K, R, P와 왜곡 계수 |

시각은 `run.jsonl` 각 행의 시뮬레이션 시간 `t`를 나노초로 변환합니다. 한 행에서 읽은 메시지는 시각이 모두 같습니다. 헤더가 없는 `/action`에는 bag의 기록 시각을 사용합니다.

통상 주행 기록은 10 Hz, 영상은 2 Hz입니다. 실제로 영상이 있는 시점에만 세 영상과 보정 정보, 카메라 TF가 저장됩니다. 중간 프레임을 복제하거나 보간하지 않습니다. 예를 들어 주행 120행에 하향 라이다가 모두 있고 영상이 24세트라면 관절 기록을 제외한 메시지는 120 × 5 + 24 × 4 = 696개입니다. 120행 모두 관절을 기록했다면 816개가 됩니다. 영상 기록이 꺼져 있으면 카메라 토픽은 생성되지 않습니다.

관절 각도가 포함되면 `roam_sensors.json`의 `joints`에 `display-kinematics` 출처와 단위를 남깁니다. [관절 기록](README.md#표시용-관절-각도)은 화면 표시용 운동학 값입니다. 하드웨어 측정값이나 제어 명령으로 사용할 수 없습니다. 관절 속도와 토크 배열은 비어 있습니다.

## 카메라 좌표와 깊이

`roam-camera-1`의 320 × 180 핀홀 카메라를 지원합니다. 원본 `cameraToWorld`를 행 우선 4 × 4 행렬로 읽고, 축을 변환한 후 차체 자세를 제거하여 `base_link → camera_optical_frame`을 매 촬영 시점에 계산합니다. 경사에 따라 달라지는 카메라 자세가 이 변환에 반영됩니다. 광학 좌표의 x는 오른쪽, y는 아래쪽, z는 전방입니다.

깊이 값 0은 하늘, 유효 거리 밖 또는 미측정입니다. 유효한 픽셀 `(u, v)`의 3차원 위치는 다음과 같이 구합니다. `K`는 `CameraInfo.k`를 3 × 3으로 바꾼 행렬입니다.

```python
z = depth_mm[v, u] / 1000.0
x = (u - K[0, 2]) * z / K[0, 0]
y = (v - K[1, 2]) * z / K[1, 1]
```

깊이 영상은 리틀 엔디언이며 각 행은 640바이트입니다. RGB는 960바이트, 클래스 영상은 320바이트입니다. 클래스 이름과 표시 색은 `roam_sensors.json`의 `metadata.camera.classes`에서 찾을 수 있습니다. 클래스 ID와 개별 물체 ID는 구분해야 합니다.

## 하향 라이다

`base_link → ground_lidar`는 센서 높이만 반영하고 축은 차체와 같습니다. 각 빔의 하향 각도는 점 좌표를 계산할 때 한 번 적용합니다. 하향 센서 높이는 각 프레임의 `groundLidar.originHeightM`을 사용하며 기본 하향 각도는 6°, 최대 거리는 12 m입니다. 수평 센서의 `base_link → laser`는 `laserHeightM`을 독립적으로 읽습니다. [기체별 높이](README.md)를 참고하세요. 빔 0은 정면이며 위에서 보아 반시계 방향으로 3°씩 증가합니다.

클라우드는 120점을 원본 순서로 유지합니다. 점 하나는 리틀 엔디언 20바이트입니다.

| 필드 | 오프셋 | 형식 | 의미 |
| --- | ---: | --- | --- |
| x, y, z | 0, 4, 8 | float32 | 센서 기준 전방, 왼쪽, 위쪽 거리(m) |
| range | 12 | float32 | 원본 빔을 따른 거리(m) |
| label | 16 | uint8 | 미검출 0, 지면 1, 경계석 2, 장애물 3 |
| beam | 18 | uint16 | 빔 번호 0~119 |

미검출 빔의 x, y, z는 NaN이며 원본 거리와 빔 번호는 남습니다. 이때 `is_dense`는 false입니다. 하향 라이다의 네 라벨은 영상 클래스 표와 별도입니다.

## 입력 문제 해결

- `run.jsonl`만 가지고 있다면 [기본 변환기](README.md)를 사용하세요. 영상은 원본 ZIP에 있어야 합니다.
- 시각은 한 장면 안에서 순서대로 증가해야 합니다. 시간 초기화 전후의 기록을 합치지 마세요.
- 촬영 행에서 RGB, 깊이, 클래스 영상 또는 카메라 자세가 누락되면 변환을 중단합니다. 주행 행 전체가 영상 없이 기록된 경우는 허용합니다.
- 메타데이터는 2 MiB, 주행 기록은 256 MiB, 영상은 파일당 4 MiB까지 읽습니다. 입력 ZIP의 파일 이름을 로컬 경로로 사용하지 않습니다.
