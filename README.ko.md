# ROAM · 실제 지도 기반 오픈소스 로봇 주행 시뮬레이터

**[시뮬레이터 바로 실행 ↗](https://szara7678.github.io/roam/?lang=ko)** · [60초 소개 영상](https://szara7678.github.io/roam/film.html) · [모델별 주행 비교](https://szara7678.github.io/roam/demo.html?lang=ko) · [English](README.md) · [日本語](README.ja.md)

**v1.3.1** · [대구 ↗](https://szara7678.github.io/roam/?region=daegu&lang=ko) · [성주 ↗](https://szara7678.github.io/roam/?region=seongju&lang=ko) · [AntBot 8개 코스](https://szara7678.github.io/roam/neural.html?area=daegu&lang=ko&seed=14500) · [CSV](reports/regions.csv)

[대구 9개 구·군과 성주 10개 읍·면에서 시작점을 고를 수 있습니다. 성주 일부 지역은 건물과 횡단보도 자료가 부족합니다.](regions/README.md)

서울·대구·성주의 실제 지도에서 출발점을 고르고 로봇 6종 중 하나를 선택하세요. 보행자와 장애물을 배치하고 조명이나 노면 상태를 바꿀 수 있습니다. 브라우저에서 센서 데이터를 수집하고 직접 시범 주행한 기록으로 모델을 학습한 뒤 목적지 도착 여부와 주행 시간, 접촉 횟수를 비교하세요.

[![광화문광장에 모아 놓은 로봇 6종. 클릭하면 소개 영상을 볼 수 있습니다.](docs/watch.jpg)](https://szara7678.github.io/roam/film.html)

**로봇 6종**　Leo Rover 1.7 · TurtleBot3 Burger · TurtleBot3 Waffle Pi · ToddlerBot 2.0 · Unitree G1 · ROBOTIS AI AntBot

한 번에 한 대를 조작합니다. 휴머노이드는 이동 경로를 시험하며 관절별 보행 제어는 지원하지 않습니다.

- **데이터 수집**　위치, 속도, 조향, LiDAR를 기록합니다. RGB, 깊이, 물체 분류 영상도 저장할 수 있습니다.
- **모델 학습**　목표 지점과 LiDAR 거리 정보를 이용해 속도와 회전을 학습하고 모델을 JSON으로 저장합니다.
- **성능 비교**　조건을 바꿔 주행을 반복하거나 [서울 4개 지역의 시뮬레이션 10,000회 결과](https://szara7678.github.io/roam/results.html?lang=ko)를 살펴보세요.

[예제 · AntBot의 22초 시범 주행으로 모델 학습과 테스트 해보기](https://szara7678.github.io/roam/?example=antbot&lang=ko)

## 직접 주행하고 학습하기

[59초 조작 안내 영상](https://szara7678.github.io/roam/tour.html)

처음에는 영어로 열립니다. 상단 언어 메뉴에서 한국어·영어·일본어를 선택하면 주행과 기록을 유지한 채 화면 언어가 바뀝니다. 브라우저 저장소를 사용할 수 있으면 선택한 언어를 기억합니다.

WebGL 2를 지원하는 PC 브라우저에서 마우스와 키보드로 시작하세요. 처음 열면 서울 지도와 3D 데이터를 불러옵니다.

1. **서울 전역**에서 종로구 광화문광장을 선택하고 **여기서 시작**을 누릅니다.
2. **로봇 선택**에서 기체를 바꿔 보고 AntBot을 선택합니다.
3. **배치**에서 보행자, 방호벽, 안전콘을 각각 선택한 후 바닥을 클릭합니다.
4. **기록 → 기록 시작**을 누르고 WASD로 20초 이상 전진과 좌우 회전을 시연합니다.
5. **기록 중지 → 현재 기록으로 학습**을 누릅니다.
6. **테스트 → 시작 위치로 돌아가기**를 누른 뒤 **목적지 → 목적지 찍기**로 바닥을 클릭합니다. 도착 후 **테스트 → 최근 결과 보기**에서 결과를 저장할 수 있습니다.

공개 데모를 연속 캡처하고 클릭 위치와 자막을 더한 영상입니다. 수동 시범에서 접촉 1회가 있었고 학습 후 자동 주행 1회에서는 24.15초 동안 18.93m를 이동해 충돌 없이 도착했습니다. [결과 JSON](docs/live-result.json) · [정책 비교 데모](https://szara7678.github.io/roam/demo.html?lang=ko)

## 직접 실행하기

Node.js 24에서 아래 명령을 실행한 뒤 `dist/index.html`을 브라우저로 엽니다. 전체 폴더를 유지하면 오프라인에서도 화면 사이를 이동할 수 있습니다.

```bash
npm ci
npm run build
npm test
```

- **이전 버전 소개 영상**은 `dist/film12.html`에서 챕터별로 볼 수 있습니다. 20초에 등장하는 광화문 접촉 사례를 같은 페이지 아래에서 직접 재생할 수 있습니다.
- **테스트 → 4개 지역 · 10,000회 시험과 센서 재생**에서 지역, 상황, 시드와 정책을 고릅니다. `dist/results.html`로 바로 들어가도 됩니다. **3D로 재생**을 누르면 같은 궤적을 추적·로봇·상공 시점에서 볼 수 있습니다.
- **테스트 → AntBot 적재량 · 센서 설정**에서 Fusion을 켜면 자동 주행 중 전방 RGB-D와 LiDAR가 5 Hz로 속도를 제한합니다. 기존 제어기와 LiDAR 제동도 유지됩니다. 이 실험 기능은 320×180 소프트웨어 카메라를 쓰며 저사양 기기에서 느릴 수 있습니다.
- 자유 주행에서는 보행자를 100명까지, 광화문에서는 버스와 택시를 총 27대까지 배치할 수 있습니다. 가상 인물의 보행과 의복, 네 가지 가로수 수형, 상가 유리와 출입구를 다듬었습니다. 실제 수종이나 입점 상가를 조사한 모델은 아닙니다.

## 4개 지역에서 달라진 결과

광화문 주행 80회의 3,721개 프레임으로 **ROAM-Fusion** 감속 모델을 학습했습니다. 기존 ROAM-RL에 이 모델을 더하고, 학습에 쓰지 않은 시드로 네 지역을 시험했습니다. 가중치는 지역마다 동일합니다.

| 정책 | 무접촉 도착 | 접촉 | 시간 초과 | 도착률 | 강남·홍대·여의도 도착률 |
| --- | ---: | ---: | ---: | ---: | ---: |
| P | 1,243 | 757 | 0 | 62.15% | 62.27% |
| ROAM-BC | 1,232 | 741 | 27 | 61.60% | 62.60% |
| ROAM-DAgger | 1,237 | 762 | 1 | 61.85% | 61.93% |
| ROAM-RL | 1,237 | 760 | 3 | 61.85% | 62.00% |
| ROAM-Fusion | 1,244 | 753 | 3 | 62.20% | 62.13% |

Fusion과 RL의 도착률 차이는 +0.35%p입니다. 같은 2,000개 조건을 짝지어 계산한 근사 95% 신뢰구간이 −0.46~+1.16%p여서 성능 우위는 불분명합니다. Fusion의 접촉 753건 중 312건에서 로봇의 속력은 0.1 m/s 미만이었습니다. 보행자는 로봇에 양보하지 않고 정해진 경로를 걷습니다.

지역마다 약 16 m 구간 한 곳에서 30~100명 보행, 사각지대 횡단, 통로 차단을 시험했습니다. 벤치마크는 60 Hz 평면 동역학, 원형 충돌체, 48×24 합성 RGB-D와 120방향 LiDAR를 씁니다. 자유 주행의 Rapier 3D 환경과 조건이 다릅니다. v1.1의 4,000회나 실제 로봇의 성능과 직접 비교할 수 없습니다.

[센서 재학습과 대조 실험](docs/sensor12.md) · [실패 시드와 주행 시간·간격·급제동·전력량](reports/v12.md) · [CLI 사용법](policy/ANTBOT12.md) · [가중치](policy/fusion12.json)

## v1.1 · 광화문 보행자 구간과 AntBot 주행 시험

**4,000회 중 4,000회 무접촉 도착** · 보행자 12명이 움직이는 구간 500회에서 시간 초과 15건과 접촉 1건이 모두 해소됐습니다. 보행자 구간의 평균 시간은 20.90초에서 11.27초로 줄었습니다. 같은 8개 코스에서 시드를 반복한 시뮬레이션 결과이며, 다른 도시나 실제 로봇에 대한 안전성 검증은 포함하지 않습니다.

- [정책별 결과와 이전 버전 비교](reports/v11.md) · [4,000회 원본 CSV](reports/v11.csv) · [버전별 대응 기록](reports/v11-pairs.csv)
- [실패 재현, 원인 분석, 재학습 절차](policy/ANTBOT11.md) · [AntBot 물성과 정지거리](docs/ant11.md) · [광화문 사진과 렌더링 비교](docs/street11.md)
- 브라우저에서 **테스트 → AntBot · 8개 코스 정책 실험**을 엽니다. **시간 초과 · BC**는 시드 10100, **접촉 · DAgger**는 10111로 v1.1을 실행합니다. 빌드한 폴더의 `results11.html`에서는 이전 주행과 새 주행의 궤적을 확인할 수 있습니다.
- **테스트 → AntBot 적재량 · 센서 설정**에서 바퀴별 수직하중과 마찰력 사용률을 볼 수 있습니다. 실제 제품의 질량과 모듈 배치는 공개 사양을 따르며 무게중심, 타이어 마찰과 차체 응답은 가정값입니다.

![광화문과 세종대로의 두 렌더러 출력, 왼쪽 v1.0과 오른쪽 v1.1](docs/street11.jpg)

The five controllers share routing, a LiDAR brake and a 60 Hz planar drive model with Rapier contacts. Replaying the old failures with the routing change alone recovered all 15 timeouts. An extra 200 crowd runs held v1.1 fixed and restored the old DAgger and RL weights. Both policies finished every run either way. The paired time intervals include zero. RL was quickest, but its smallest observed gap dropped by 3 cm after retraining. The 4,000 runs did not use RGB-D assistance.

## v1.0 · archived AntBot policy lab

[Original code](https://github.com/szara7678/roam/tree/00f11a31ceec7d55b07068634166f97b097ec8ad) · [Results](reports/v10.md) · [Training](policy/ANTBOT.md) · [RGB-D assist experiment](docs/vision10.md)

## v0.9 · AntBot

**테스트 → AntBot으로 주행 시험**에서 0, 10, 20 kg과 젖은 노면, 센서 잡음을 선택하세요. **기록**에서 RGB·깊이·분할과 IMU, 바퀴별 엔코더, GNSS, LiDAR를 묶어 저장합니다. [적재와 경사별 제동 실험, 센서와 가정](docs/ant09.md) · `node ant-test.mjs`

## v0.8 · 광화문광장

[서울시 사진과 비교한 장면 및 주행 조건](docs/street08.md) · 동상 앞 전시물 3개의 시각 형상과 충돌 영역, 광장 바닥, 동쪽 건물, 대기 및 AntBot 도색을 변경했습니다.

## New in v0.7

ROAM takes its name from the verb *roam*. The simulator can explore different regions. Seoul is the first physics map.

- **테스트**에서 기본 경로 추종, ROAM-BC, ROAM-Demo를 나란히 평가합니다. [세 번의 시범과 72회 주행 결과](reports/v07.md)에 시범 명령, 원자료, 학습과 재현 방법을 담았습니다. **기록**에서 직접 수동 주행을 기록하고 브라우저에서 내 정책을 학습하거나 저장할 수 있습니다.
- [Unitree G1 29축과 ROBOTIS AI AntBot](robot_lab/large/README.md)의 제조사 공개 URDF 형상을 포함합니다. 기체는 여섯 종이며 주행에는 단순한 충돌체와 센서를 사용합니다.
- **광화문광장**에서 서울의 [재질 개선](docs/street07.md)과 별개로 **실사 거리**를 열 수 있습니다. 삿포로 스스키노 교차로의 가우시안 375,000개를 직접 렌더링하고 기기의 표준 .splat 파일도 열 수 있습니다. 가우시안 뷰어는 시각화 전용입니다.

[Sapporo Susukino – October 14th, 2025](https://superspl.at/scene/43789941) by horiaki · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · cropped, subsampled and color-converted for ROAM. [Source and conversion notes](splats/NOTES.md)


## Earlier changes in v0.6

- Inspect four models converted from published robot descriptions. Three URDFs and the ToddlerBot 2XC MJCF supply mesh geometry and joint frames. See [model preparation and limits](robot_lab/README.md) and [ROS 2 export](ros2/README.md).
- **광화문광장 → 거리 둘러보기**에서 서점 모퉁이와 빵집, 꽃집, 골목 카페로 이동하세요. 보행자의 옷과 관절 모션, 차량, 접촉 음영과 가로등을 개선했습니다. 상점과 내부 이미지는 가상입니다.
- **테스트 → 학습 정책의 판단 과정**에서 다음 경유지와 합성 라이다가 속도 명령에 어떻게 반영되는지 확인하세요. [학습 방법과 48회 주행 결과](reports/v06.md)에 교사 규칙과 기본 경로 추종의 차이, 실험 조건과 수치를 공개합니다.

## Robot selection

Select **로봇 선택** for Leo Rover 1.7, TurtleBot3 Burger, TurtleBot3 Waffle Pi, ToddlerBot 2.0, Unitree G1 or ROBOTIS AI AntBot. Each profile sets a speed envelope, footprint, camera and virtual scan origin. Use 1×, 4× or 8× to change simulation time. The old `rover` and `humanoid` identifiers remain available for reproducible scripts.

**광화문광장 → 거리 둘러보기**에서 아홉 장면을 바로 열 수 있습니다. 광화문 일대의 건물, 동상과 전광판을 새로 그렸습니다. 같은 장소에서 옷차림과 보행 동작, 차량 실루엣, 햇빛과 노면 반사를 비교하세요. [로봇별 공개 사양과 시험 결과](reports/v05.md)에 주행 조건과 사진 출처를 정리했습니다.

## Street rendering

Use the weather control at the top of the screen to compare daylight, sunset and wet streets. Press **C** for a street-level camera. The simulation still runs at a fixed 60 Hz physics step. Graphics speed depends on the device. WebGL 2 is recommended for movement, especially with wet reflections enabled.

The WebGL pass traces reflections in screen space, so off-screen objects may disappear in reflections. The software renderer separately shades the RGB camera with mipmapped materials and cutout shadows. Image-space antialiasing for the player does not modify sensor depth or class buffers. Run `node software/test.mjs` to check these invariants. The recordings in `examples/` are the original v0.3 fixtures for reproducibility.

**서울 거리 그래픽** · 광화문광장에서 오른쪽 위 날씨를 ‘비 온 뒤’로 바꾸고 세종대로를 향하면 노면에 차량과 유리창이 비칩니다. 해질녘에는 가로수와 사람의 그림자가 길어집니다. 상점과 건물 외벽, 포장 무늬, 점자블록, 배수구와 조경은 가상 연출입니다. 시뮬레이터의 주행·충돌 형상이나 실제 접근성 판단 자료로 쓰지 마세요.

## Quick start

```sh
npm ci
npm run build
npm test
```

Open **dist/index.html** to drive, **dist/splat.html** to navigate the scan, or **dist/lab.html** to inspect sensor recordings and rotate the point clouds. The static build works offline after installation. Use Node 24. Python 3.12 is optional.

| Experiment | Begin here |
|---|---|
| Train a navigation agent with continuous controls | [Gymnasium environment](gym/README.md) |
| Reproduce the five task benchmark | [Results](reports/drivecheck.md) · [Policy interface](policy/ONNX.md) |
| Replay RGB, depth, semantic labels, two LiDAR scans and TF | [ROS 2 bag converter](ros2/CAMERA.md) |
| Reconstruct a static indoor scene | [RGB-D fusion](indoor/README.md) · [Video + known poses](video/README.md) |
| Use a map in another simulator | [SDF, USD, Nav2](export-support/README.md) · [Terrain](elevation/README.md) |
| Inspect sample data | [Synthetic examples](examples/README.md) · [Contributing](CONTRIBUTING.md) |

**Limits.** A navigation sandbox with simplified rigid body proxies. No joint-level locomotion or sensor noise calibration. Urban geometry and elevations are approximate. Video reconstruction requires known camera intrinsics and metric poses. Map and terrain licenses are separate from the MIT code.

![Lighting variants and aligned RGB, depth and semantic frames](docs/preview.jpg)

## 서울에서 시작하기

서울 25개 구의 공개 도로·보도·건물 윤곽과 높이 자료를 활용해 이동 데이터를 수집하고, 같은 경로를 다른 정책으로 시험하는 로봇 시뮬레이터입니다. 가상 물류 실습장도 포함했습니다.

## 먼저 둘러보기

- **서울 전역**을 열어 자치구와 대표 역, 위경도를 검색하거나 원하는 지점을 누르세요. 모바일에서는 왼쪽 위 장소 이름을 누르면 메뉴가 열립니다. 보행자와 건물에 겹치지 않도록 가까운 통행 지점으로 조정할 수 있습니다.
- **세종대로 횡단**에서 전진하면 동쪽으로 약 40 m를 이동합니다. 수동 비교 시험은 배치 패널에서 보행자를 0명으로 설정했습니다. 신호등은 장식입니다.
- **남산 오르막**에서 전진하면 40 m 동안 약 1.75 m 높아지는 산책로를 체험합니다. 우측 하단에 노면, 진행 방향 경사와 추정 고도가 표시됩니다. 지면 높이, 경사, 노면 코드가 기록에 함께 들어갑니다.
- 구역 하나는 1,000 × 1,240 m입니다. 수동 이동 중 경계까지 64 m 미만이면 현재 위치 중심으로 다음 구역을 요청합니다. 교체할 때 일시적으로 멈추고 보행자와 차량이 초기화됩니다. 서울 외곽의 자료가 없는 구간은 비어 있을 수 있습니다. 목적지 지정, 테스트, 지도 추출은 활성 구역 안에서 사용합니다. 광화문 광장 기본 장면에는 기존 상세 배치와 주행 차량이 있고 다른 구역은 서울 통합 데이터에서 생성합니다.
- 전체 지도의 색으로 녹지, 건물, 차도, 보행로, 횡단보도를 구분합니다. 앱에서 민트색 길과 흰색 구간을 따라 이동할 수 있습니다.

## 설치 없이 시작하기

배포 ZIP은 압축을 푼 후 ROAM.html을 Chrome 또는 Edge에서 여세요. GitHub 소스는 위 빌드 명령을 실행한 뒤 dist/index.html을 여세요. 파일은 외부 네트워크 없이 동작합니다. WebGL 2를 쓸 수 없으면 같은 3D 형상을 CPU에서 그립니다. CPU 모드에서는 이동할 때 해상도를 낮춥니다. 모바일은 가로 화면을 권장합니다.

1. 도보로 시작합니다. **로봇 선택**에서 원하는 기체를 고르세요. **기록**에서 전방 카메라를 선택하고 **기록 시작**을 누르세요.
2. **목적지 → 세종대왕 동상 앞**을 고릅니다. 원하는 지면을 직접 눌러도 됩니다.
3. **배치 → 방호벽**을 누르고 경로 앞쪽 바닥에 놓으세요. 선택 끝내기를 누르면 다시 이동을 지시할 수 있습니다. 물체는 96개, 움직이는 보행자는 45명까지 가능합니다.
4. **기록 → 기록 중지 → 데이터 세트 ZIP**을 저장하세요. 모드나 시작 위치를 바꾸면 기록은 멈춥니다. 새로 기록하거나 새로고침하기 전에 저장하세요.
5. **지도 추출 → 지도에서 직접 자르기**로 경로가 포함된 사각형을 그려 **시뮬레이터용 ZIP 저장**을 누릅니다. 필요하면 전체 지도나 크기 프리셋을 선택합니다.
6. **테스트 → 동일 조건에서 정책 비교**에서 광장 배송이나 방호벽 추가를 실행하세요. 화면에 배치한 물체와 무관한 별도의 고정 시험입니다. 현재 위치에서 직접 시험하려면 **테스트 → 배송 목적지 찍기**를 사용하세요.
7. 왼쪽 위 장소를 눌러 광화문, 이순신 장군 동상, 세종문화회관, 물류 실습장으로 이동할 수 있습니다. 실습장은 입고 A에서 가상 화물을 받아 출고 B로 운송하는 흐름입니다. 픽업과 인계는 위치 조건에 따라 처리합니다.

| 조작 | 키보드와 마우스 | 터치 |
|---|---|---|
| 이동, 방향 전환 | WASD 또는 방향키 | 왼쪽 조이스틱 |
| 가속 | Shift | 가속 버튼 |
| 시점 전환 | C | 우측 상단 카메라 |
| 둘러보기, 확대 | 드래그, 휠 | 드래그, 두 손가락 |
| 넓은 지도 | M 또는 미니맵 | 미니맵 |
| 주행 중단 | Space 또는 직접 조작 | 정지 버튼 또는 조이스틱 |
| 일시정지 | P | 일시정지 버튼 |

## 카메라로 지도를 만들기

- 오른쪽 위 해 모양을 눌러 맑은 낮, 해질녘, 비 온 뒤를 바꿉니다. 반사와 그림자는 시각적인 차이입니다. 노면 마찰은 같습니다.
- 기록 패널에서 RGB, 깊이, 분할을 전환하세요. 현재 프레임 ZIP으로 한 장씩 내보내거나 주행을 기록할 수 있습니다. 센서 실험실에서 ZIP을 열면 동일 픽셀의 물체와 광학축 거리를 볼 수 있습니다. 실내 점군 두 개는 독립적인 창고 실험이며 직접 열어 본 ZIP의 실시간 복원 결과가 아닙니다.
- 세 영상은 같은 320×180 전방 카메라의 깊이 버퍼와 삼각형 판정을 공유합니다. 2 Hz로 최대 300세트를 저장합니다. 깊이는 16비트 흑백 PNG이고 단위는 mm입니다. 하늘과 65 m 밖의 값은 0입니다. 분할 PNG에는 RGB 색 대신 8비트 클래스 번호가 있습니다. metadata.json에 내부행렬과 클래스 표, run.jsonl에 자세와 파일명이 들어갑니다. 기록용 카메라는 WebGL 기기에서도 CPU를 사용합니다.
- 10 Hz 주행 기록의 groundLidar는 지면 방향으로 6° 기울인 보조 스캔입니다. 수평 광선과 같은 높이에서 120개를 쏩니다. 기체마다 다른 높이는 laserHeightM에 미터 단위로 기록합니다. 최대 거리는 12 m입니다. 신호등, 상점, 장식과 보이지 않는 면은 신뢰할 수 있는 현장 장애물 정보가 아닙니다.

```sh
python -m pip install -r gym/requirements.txt -r video/requirements.txt rosbags==0.11.11
python gym/example.py --scenario seoul --mode leo
python gym/test_env.py
python ros2/camera_bag.py examples/crossing.zip out/drive_bag --verify
python indoor/fuse.py examples/warehouse.zip --floor 0 -o out/warehouse
python video/depth.py examples/video/warehouse.mp4 examples/video/poses.json -o video_estimate.zip --planes 160
python video/check.py video_estimate.zip examples/video/reference
python indoor/fuse.py video_estimate.zip --floor 0 -o out/video_map
```

가상 깊이 카메라의 24장으로 115,215개 점을 만들었습니다. 별도의 3초짜리 RGB 영상과 알려진 카메라 자세로 21,432개 점을 복원했습니다. 후자는 0.65~12 m 범위의 정답 중 19.85%에만 추정값이 남았습니다. 남은 픽셀의 깊이 오차 중앙값은 9.2 cm, 90백분위는 55 cm입니다. 드러나지 않은 부분을 주행 가능 공간으로 취급하지 마세요. 현재는 캘리브레이션과 프레임별 위치·방향을 함께 입력해야 합니다.

## 정책을 시험하고 학습하기

모든 명령은 package.json이 있는 루트에서 실행합니다. Node.js 24로 확인했습니다. Node와 Python은 개발 및 데이터 변환 때만 필요합니다.

```sh
npm ci
npm test
node drivecheck.mjs --cached-v02
node slopes.mjs
npm run build
node evaluate.mjs ../new-results - rover 3
```

빌드 파일은 dist/index.html에 생성됩니다. 평가 명령은 초기 시드 890부터 892까지 5개 코스에서 기본 경로 추종과 내장 정책을 각각 실행합니다. 첫 시드의 정책별 기록 중 학습 정책의 JSONL 5개를 보관하고, 모든 결과를 results.json에 기록합니다. 이미 있는 출력 폴더는 덮어쓰지 않습니다.

**직접 주행한 데이터로 실험하기**. JSONL 파일을 한 개 이상 준비합니다. 위치가 다양한 직선, 좌우 회전, 감속과 우회 구간을 담으세요. 아래 예시는 동봉한 모의 주행 5개를 사용합니다. 직접 녹화한 파일로 경로를 바꾸어 실행할 수 있습니다.

```sh
python3 -m pip install numpy scikit-learn
python3 policy/imitate.py examples/training/course-*.jsonl -o ../my-policy.json
node evaluate.mjs ../demo-test ../my-policy.json rover 3
```

앱에서 **테스트 → 정책 JSON 불러오기**로 결과를 적용하세요. 수동 조작은 이후 최대 2.5초의 궤적에서 목표 방향을 근사하고, 자동 주행은 기록된 관측값을 사용합니다. 후진은 학습에서 제외합니다. 예시의 demo-policy.json은 내장 정책 주행에서 얻은 635개 샘플로 훈련했습니다. 같은 코스 재실행은 연결 점검용입니다. 일반화 성능은 다른 장소와 장애물 배치로 검증하세요.

- policy/train.py는 단순 제어 규칙이 만든 합성 데이터 25,000건으로 내장 정책 local.json을 다시 만듭니다. 3,000건은 검사용입니다. 재실행하면 해당 파일을 교체합니다.
- policy/ONNX.md에 ONNX 변환법과 입력·출력 명세가 있습니다. 지원 범위는 5개 관측값을 받아 전진·회전 속도 비율을 내는 순차형 MLP입니다. 모델 파일 하나만으로 임의의 관절 제어기를 실행할 수 없습니다.
- suite.js의 runCase 함수로 단일 시드와 이동체를 바꿔 시험할 수 있습니다. JSONL 기록의 scan은 3도 간격 120개 거리이며 정면부터 반시계 방향 순서입니다. 최대 측정 거리는 30 m입니다. 높이 0.42 m에서 스캔합니다. 전방 카메라는 320×180 JPEG입니다.
- software/render.c는 CPU 대체 렌더러입니다. 컴파일된 render.wasm을 포함했습니다. 수정 후 Zig 0.14.1이 PATH에 있을 때 sh software/compile.sh를 실행하고 다시 빌드합니다.

## Gazebo, Isaac Sim, ROS 2

별도 지도 묶음에는 광화문, 강남, 남산, 한강과 물류 실습장 외에 서울 25개 구의 작은 구역이 들어 있습니다. 각 지도 안의 README.md를 따라 world.sdf 또는 world.usda를 열고 자신의 로봇을 추가하세요. Nav2의 map.yaml, map.pgm과 범용 OBJ도 포함합니다. 준비한 지도를 다시 생성하거나 자체 구역을 자르는 명령은 export-support/README.md에 있습니다.

```sh
node export-support/export.mjs seoul ../plaza.zip -75 -140 75 100
python3 -m zipfile -e ../plaza.zip ../plaza
python3 -m pip install rosbags==0.11.11
python3 ros2/convert.py examples/training/course-3.jsonl ../route_bag --scene ../plaza/scene.json --engine rosbags
```

앱의 좌표는 x 동쪽, y 위쪽, z 남쪽입니다. 시뮬레이터의 ENU 좌표는 (x − cx, cz − z, y)이며 cx와 cz는 잘라낸 지도 중심입니다. 북쪽을 향한 앱 yaw 0은 ENU에서 +π/2입니다. ROS 2 bag은 /scan, /odom, /tf, /action 네 토픽을 담습니다. ros2/README.md에 재생 방법과 ROS 2 설치 환경용 대안이 있습니다.

## 지도와 그래픽

- 서울시와 인접 완충 지대의 OSM 자료를 917개 타일로 구성했습니다. 179,128개 건물 도형 중 29,621건에 높이 태그가 있고 16,089건은 층수, 나머지는 추정값을 사용했습니다. 도로와 경로 139,655개가 들어 있습니다. 인도 선 9,546개와 건널목 선 9,098개를 읽었으며 횡단보도 지점 14,226개는 선 정보와 중복될 수 있습니다. 자세한 기준과 원천은 citydata/README.md에 있습니다.
- surface가 sidewalk이면 직접 매핑된 인도입니다. sidewalk_offset은 도로 속성에서 옆으로 띄워 배치한 인도 또는 광화문에서 보완한 인도입니다. path는 보행로 등이며 도로변 인도로 단정할 수 없습니다. 교차로의 선과 점을 합치는 과정에서 일부 횡단보도 길이, 방향, 유도블록 위치를 추정했습니다. 이동 비용을 이용해 자동 경로가 차도보다 보행로와 횡단보도를 선호하도록 했습니다. 도로 법규나 신호 체계를 재현하지 않습니다.
- 보차도 경계석은 지도에서 보행로와 도로가 나란한 구간에 생성합니다. 기본 높이 16 cm이며 횡단부 양쪽은 작은 블록으로 낮추고 입구를 비웁니다. 횡단 경사와 턱의 정확한 위치는 실측하지 않았습니다. 기관에서 확보한 고해상도 표고 GeoTIFF는 elevation/README.md에 따라 선택적으로 적용할 수 있습니다.
- 약 25 × 31 m 간격의 Copernicus GLO-30 수치표면모델을 평활화한 후 10 m 격자에 보간했습니다. 표고 기준은 EGM2008입니다. 3D 노면과 충돌 지형은 같은 삼각형을 기준으로 합니다. 높이의 실측 간격은 10 m보다 넓습니다. 실제 경사와 차이가 있고 교량 상판, 터널, 수심, 계단, 연석과 휠체어 경사로를 측량 수준으로 모델링하지 않습니다.
- 건물 외장과 간판, 가로수, 점자블록, 신호기, 사람, 버스 등은 합성 요소입니다. 장식은 물리 엔진에 모두 들어가지 않으며 실제 매장이나 신호 상태를 나타내지 않습니다. WebGL 2에서 cityart.js의 자체 GLSL 하늘, 유리 반사와 ground.js의 포장·수면 재질을 사용합니다. CPU는 software/render.c의 삼각형 래스터화, 알파 판정, 파노라마, 안개와 그림자를 사용합니다. 하늘과 지면은 Poly Haven의 CC0 원본에서 가공했습니다.
- 참고한 공개 구현에는 [Slop New York](https://github.com/mrdoob/slop-newyork/blob/main/index.html)의 TSL 재질 구성과 [Go To Ann Arbor](https://github.com/mrubens/go-to-ann-arbor/blob/main/APP.md)의 건물 내부와 물 표현이 있습니다. ROAM의 모델과 셰이더는 자체 구현입니다.

## 기존 버전의 재현 시험

reports/drivecheck.md, driving.csv에 같은 수동 입력으로 재생한 116회와 측정 방법을 담았습니다. 광장의 두 구간에서 v0.2와 v0.3은 각각 8회 모두 도착했고 접촉은 없었습니다. 네 모드가 횡단부로 모두 지나가고 옆 경계석에서는 모두 멈추는지도 별도로 확인했습니다. 자치구별 시험은 방향이 자동 선택된 3초간의 출발 동작입니다. 도시 전체 주행의 통과율을 의미하지 않습니다. --cached-v02 옵션은 보존한 v0.2 측정 기록 8회를 사용하고 v0.3를 다시 실행합니다.

남산과 광화문의 40 m 비교 12회는 reports/slopes.md와 slopes.csv에 정리했습니다. 오르막과 내리막 속도의 차이는 경사 기반 속도 보정과 물리 엔진의 접촉 효과를 합친 결과입니다. 토크 제어나 자전거 동역학을 실측한 값은 아닙니다.

로버에 5개 과제와 시드 890, 891, 892를 적용했습니다. 수평 LiDAR를 이용한 감속을 반영한 뒤의 결과입니다. 속도보다 접촉 감소를 우선한 조정입니다.

| 제어기 | v0.2 성공 · 접촉 | v0.3 성공 · 접촉 | 평균 소요 시간 |
|---|---|---|---|
| 기본 추종 | 15/15 · 0회 | 15/15 · 0회 | 12.82 → 13.37초 |
| ROAM-BC | 15/15 · 1회 | 15/15 · 0회 | 13.07 → 13.15초 |

시드 891 동상 우회에서 발생했던 접촉이 사라졌습니다. 60 Hz 물리 적분과 10 Hz 제어를 사용한 시뮬레이션 시간입니다. [이전 기록](reports/policy-v02.json)과 [새 기록](reports/policy.json)을 비교하세요. 635개 모의 주행 샘플로 다시 훈련한 [예시 모델 결과](reports/demo-policy.json)는 15회 성공, 접촉 0회입니다. 학습과 평가에 동일한 코스가 포함되어 일반화 성능을 판단할 수 없습니다.

Gymnasium에서는 두 직선 코스와 4개 모드로 목표 방향을 따라가는 예시 제어기를 실행했습니다. 8회 도착, 접촉 0회입니다. [Gymnasium 결과](reports/gym.txt)는 학습 정책 시험과 별개입니다.

## 사용 범위

- 이동체는 직립 원기둥 충돌체입니다. 바퀴와 관절은 시각적으로 움직이며 중력과 접촉, 마찰, 물체 낙하는 Rapier에서 계산합니다. 보행 균형, 손 조작, 실제 로봇 안전 판정에 사용할 수 없습니다. 120개 광선은 간이 거리 센서입니다.
- 추출본은 정적 장애물과 지형 위주의 시뮬레이터용 지도입니다. 보행자, 차량과 웹 전용 사실적 재질은 포함되지 않습니다. 물체는 현재 위치와 수평 회전을 반영합니다. 2D Nav2 지도는 고도와 실제 통행 가능 여부를 모두 표현하지 않습니다. 웹 장면의 수면 진입 제한과 Nav2 점유 지도는 별개입니다.
- 25개 자치구 표본과 큰 구역, 물류 실습장을 합친 30개 지도에 대해 libsdformat12 파싱과 OpenUSD 26.11의 구조 검사를 수행했습니다. reports/export-check.csv에서 세부 결과를 볼 수 있습니다. Gazebo 또는 Isaac Sim에서 로봇을 올려 실제 물리 동작을 검증하는 단계는 남아 있습니다.

## 다음 단계

휴대폰 촬영에서는 보정값과 시간 동기화된 자세를 함께 수집하고, 자세가 없는 영상의 경우 카메라 추적과 절대 크기 복원이 추가로 필요합니다. 이후 관측되지 않은 영역 검출과 재촬영 안내, 문과 다층 공간 연결, Gazebo와 Isaac Sim에서 실제 기체 모델을 올린 평가를 진행할 수 있습니다.

## 배포 조건

직접 제작한 프로그램과 가상 실습장은 MIT입니다. 지도는 © OpenStreetMap contributors · [ODbL 1.0](https://www.openstreetmap.org/copyright)입니다. 음영과 지형에 사용하는 고도 자료에는 별도 조건이 적용됩니다. NOTICES.txt, citydata/README.md, elevation/README.md에 출처와 조건을 수록했습니다.

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
https://doi.org/10.5270/ESA-c5d3d65

