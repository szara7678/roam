# 대형 로봇 2종의 설계 원본과 검증

ROAM v0.7의 G1과 AntBot은 제조사가 공개한 설계에서 링크, 관절축, 가동 범위와 삼각형 메시를 읽습니다. 이동은 ROAM의 평면 속도 제어와 중력·접촉 계산을 사용합니다. 화면과 `/joint_states`의 관절 각도는 이동 거리에 맞춰 계산한 표시용 값입니다. 실제 로봇을 구동할 수 있는 명령이 아닙니다.

| 프로필 | 공개된 설계 | 링크와 가동 관절 | 원본 라이선스 |
| --- | --- | --- | --- |
| `g1` | [Unitree G1 mode 11 URDF](https://github.com/unitreerobotics/unitree_ros/blob/be7cab11443e37044c0b548a1073b0012f411133/robots/g1_description/g1_29dof_mode_11.urdf) | 38개, 29축 | [BSD-3-Clause](https://github.com/unitreerobotics/unitree_ros/blob/be7cab11443e37044c0b548a1073b0012f411133/LICENSE) |
| `antbot` | [ROBOTIS AI AntBot Xacro와 메시](https://github.com/ROBOTIS-move/antbot/tree/ad2d4949a03fe54510f1a3da1f9756e2a6a34fec/antbot_description) | 29개, 조향 4축과 구동 4축 | [Apache-2.0](https://github.com/ROBOTIS-move/antbot/blob/ad2d4949a03fe54510f1a3da1f9756e2a6a34fec/LICENSE) |

## Unitree G1

[공식 사양](https://www.unitree.com/g1/)의 기립 치수는 높이 1.32 m, 폭 0.45 m, 두께 0.20 m입니다. [G1 설명 패키지](https://github.com/unitreerobotics/unitree_ros/blob/master/robots/g1_description/README.md)의 29축 모델에서 양쪽 팔꿈치를 1.363 rad, 어깨 롤을 ±0.118 rad로 두었습니다. 이 자세의 표시용 메시를 측정하면 높이 1.323 m, 폭 0.451 m, 깊이 0.215 m입니다. 골반 기준점을 지면 위 0.792273 m에 두면 D435와 Mid-360 원점 높이가 각각 1.266143 m와 1.264707 m입니다.

모의 보행 속도 상한은 1.1 m/s입니다. 좌우 고관절과 무릎, 발목을 반대 위상으로 움직이며 팔과 허리를 연동합니다. 다리 균형, 발바닥 마찰, 외란 복원과 전도는 검증하지 않습니다.

[Isaac Sim 6.3 휴머노이드 카탈로그](https://docs.isaacsim.omniverse.nvidia.com/6.3.0/assets/usd_assets_robots_humanoid.html)의 `Unitree/G1/g1.usd`는 43자유도 모델입니다. `Unitree/G1_23dof/g1.usd`도 별도로 있습니다. 이 두 자산은 이번 29축 모델과 관절 목록이 다릅니다. USD로 옮길 때에는 이름으로 관절을 대응시키고 손, 허리와 기준 자세를 확인하세요.

## ROBOTIS AI AntBot

[제조사 설명](https://robotis-move.github.io/antbot/introduction/)에 따르면 라스트마일 배송용으로 개발한 플랫폼입니다. [공식 사양](https://robotis-move.github.io/antbot/hardware/specifications/)은 길이 0.762 m, 폭 0.582 m, 본체 높이 0.766 m, 플래그 포함 높이 1.373 m, 자체 질량 62.1 kg, 적재 권장 10 kg, 최대 20 kg, 권장 최고 속도 2.0 m/s입니다. 적재량에 따른 동역학은 구현하지 않았습니다.

공개 설계의 바퀴 중심은 `base_link`보다 120 mm 높고 반경은 103 mm입니다. 타이어를 지면에 맞추려고 `base_link`를 17 mm 내렸습니다. 깃발까지 포함한 표시용 메시의 길이, 폭, 높이는 각각 0.761 m, 0.645 m, 1.352 m입니다. 유연한 깃발은 충돌체에서 제외합니다. 차체의 기하학적 반대각선은 약 0.479 m로, 모의 주행의 충돌 반경을 0.48 m로 설정했습니다.

조향축의 위치는 중심에서 종방향 ±265 mm, 횡방향 ±200.5 mm입니다. 각 조향축에서의 속도를 구해 ±90도 범위에서 바퀴 방향과 회전 부호를 정합니다. 조향축과 바퀴 중심 간격 55.5 mm를 회전량 계산에 반영합니다. 주행 정책이 내는 명령은 전진과 회전 두 축이며, 독립적인 횡이동 명령은 지원하지 않습니다. [공식 ROS 2 패키지](https://github.com/ROBOTIS-move/antbot)는 센서, 제어, Gazebo 시뮬레이션도 제공합니다. 여기서 사용한 입력은 기본 센서 프레임과 가상 라이다이며 실기 캘리브레이션은 적용하지 않았습니다.

## 원본 가져오기와 재현

저장소 루트에서 Python 3.12로 실행합니다.

```sh
python -m pip install -r robot_lab/requirements.txt
python robot_lab/large/build.py --cache out/large
python robot_lab/large/verify.py --cache out/large
npm ci
node fleet-test.mjs
```

- [sources.json](sources.json)에 각 파일의 커밋과 SHA-256이 있습니다. 두 패키지의 설계와 라이선스 등 45개 파일을 모두 검증합니다. 로컬 원본을 쓸 경우 `--offline`으로 다운로드를 차단할 수 있습니다.
- `--check-only`는 무결성을 확인하고 `out/large/g1/relative.urdf`, `out/large/antbot/relative.urdf`를 생성합니다. 경로 기준을 바꾼 URDF에는 원본과 같은 메시가 필요합니다. AntBot의 하드웨어 플러그인을 사용하려면 별도 제조사 패키지가 필요합니다.
- 일반 빌드는 [compiled](../compiled/) 아래 두 JSON과 [origins.json](origins.json)을 갱신합니다. 메시를 단순화하고 위치를 10 µm 또는 50 µm 단위로 저장합니다. STL에 없는 색, 재질과 초기 자세는 ROAM에서 지정합니다. 변환에 따른 오차가 있으며, 제작용 CAD로 사용할 수 없습니다.
- MuJoCo 3.3.7은 STL 하나당 최대 20만 개의 면을 읽습니다. AntBot 본체 STL은 297,092개이므로 `verify.py`에서만 본체 시각 메시 하나를 생략합니다. 브라우저에는 그 메시도 변환해 넣었습니다. MuJoCo 검사는 고정된 베이스에서 링크 원점 67개를 대조하고 각 모델을 20스텝(0.04초) 적분합니다. 실제 주행과 균형을 검증하는 절차는 별도로 필요합니다.
- `fleet-test.mjs`에서 Three.js 링크 원점과 [기준 좌표](origins.json)를 비교하고, 크기와 조향·보행 표시, 모의 주행, 관절 로그, 센서 높이를 점검합니다.
- 라이선스와 변경 사항은 [NOTICES.txt](../../NOTICES.txt)에도 수록했습니다. ROAM 통합은 독립 개발이며 제조사 인증을 받은 제품이 아닙니다.
