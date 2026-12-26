# 로봇 설계 파일과 주행 기록

기체를 고르면 URDF 또는 MJCF의 링크 관계, 관절의 회전축과 위치, 부품 형상을 반영한 모델을 표시합니다. 앱은 미리 변환된 파일을 사용합니다. **로봇 선택 → 기체 가까이 보기**에서 드래그하거나 확대하세요. **현재 관절 각도 저장**으로 한 자세를 저장할 수 있습니다. 주행 중에는 **기록**에서 10 Hz로 자세를 모을 수 있습니다.

| 앱 ID | 원본 | 링크 수 | 기록 관절 수 |
|---|---|---:|---:|
| leo | [Leo Rover · Leo description](https://github.com/LeoRover/leo_common/tree/98c0b0f1a3e6f32770176fd2ca1f78541c238f49/leo_description) | 12 | 4 |
| burger | [TurtleBot3 Burger](https://github.com/ROBOTIS-GIT/turtlebot3/tree/0def6a8d61f169a5727846a6aa7d79ebf4406b0a/turtlebot3_description) | 7 | 2 |
| waffle | [TurtleBot3 Waffle Pi](https://github.com/ROBOTIS-GIT/turtlebot3/tree/0def6a8d61f169a5727846a6aa7d79ebf4406b0a/turtlebot3_description) | 11 | 2 |
| toddler | [ToddlerBot 2XC · MJCF](https://github.com/hshi74/toddlerbot/tree/6258f95d23d86c02f01e6d3e6763a9986c2cf8ec/toddlerbot/descriptions/toddlerbot_2xc) | 45 | 44 |

URDF의 고정 관절은 각도 기록에서 제외합니다. ToddlerBot의 루트 자유 관절은 별도이며 회전 관절 44개 중 구동기는 30개입니다. 모델과 웹 화면에서 사용하는 이름은 같은 로봇 계열을 가리킵니다. Leo 프로필은 1.7의 명목 사양, 시각 모델은 leo_description 2.3.0의 기본 안테나와 고정 로커 구성을 씁니다. 표시 높이는 약 249 mm로 명목 높이 305 mm와 다릅니다. ToddlerBot의 초기 자세는 약 533 mm, 명목 높이는 560 mm입니다. 제어용 속도와 가상 센서 배치는 fleet.js에 있습니다.

## Python 3.12에서 가져오기

저장소 최상위에서 가상 환경을 사용합니다. 지정된 공개 출처에서 최초 한 번 파일을 받아 로컬에서 변환합니다. 이미 원본 묶음이 있으면 아래 경로 대신 압축을 푼 원본 폴더를 지정해도 됩니다.

```sh
python -m pip install -r robot_lab/requirements.txt
python robot_lab/prepare.py out/descriptions
python robot_lab/reference.py out/descriptions
python robot_lab/verify.py out/descriptions
npm ci
node fleet-test.mjs
npm run build
```

- [sources.json](sources.json)에 경로, 저장소, 고정 커밋, SHA-256을 기록했습니다. Xacro는 이 목록의 검증된 입력에만 사용하세요. Leo의 매크로를 펼치고 TurtleBot3의 기본 네임스페이스는 빈 문자열로 둡니다. ROS에서 원본 URDF의 package URI를 사용할 때는 해당 description 패키지를 등록해야 합니다.
- `prepare.py`가 시각 메시를 단순화하고 정점을 0.01 mm 단위로 양자화합니다. 양자화 간격은 형상 정확도를 뜻하지 않습니다. 색상 일부를 구분이 쉬운 값으로 바꾸고 압축해 compiled 아래에 기록합니다. x 전방, y 왼쪽, z 위를 브라우저에서 각각 −Z, −X, +Y로 바꿉니다.
- `reference.py`는 URDF의 원점과 MJCF의 home 자세에서 링크 원점을 계산합니다. `fleet-test.mjs`가 실제 Three.js 변환을 적용한 원점과 이 값의 차이를 0.002 mm 이내로 확인합니다. 외형의 세부 표면, 질량 분포, 구동 성능 검사는 포함하지 않습니다.
- `verify.py`는 MuJoCo에서 20스텝 적분해 위치값 변화와 수치 오류를 확인합니다. URDF 기체는 시각 메시를 빼고 바퀴에 초기 속도를 줍니다. 바닥을 주행하는 실험은 아닙니다. MJCF는 원본 scene.xml 전체를 사용하고 home에서 무구동으로 시작합니다.
- `jointPositionRad`는 바퀴의 경우 차체 이동량과 회전량으로 계산한 무미끄럼 가정의 각도입니다. 이족 모델은 home 자세 위에 팔과 다리의 주기 운동을 더합니다. `jointSource`는 `display-kinematics`입니다. 로봇 훈련에 사용할 때 인코더 측정값이나 모터 명령으로 취급하지 마세요. [ROS 2 기록](../ros2/README.md)에서도 동일한 제한이 적용됩니다.

브라우저 물리는 Rapier의 직립 원기둥과 지형 충돌을 사용합니다. 관절별 접촉과 토크, 균형 제어, 폐쇄 기구 제약은 웹에서 풀지 않습니다. 원본 소프트웨어와 변환한 데이터에는 각각 Apache-2.0 또는 MIT 조건이 적용됩니다. [NOTICES.txt](../NOTICES.txt)를 함께 배포하세요.
