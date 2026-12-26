# 서울과 주변 산지의 표고

서울 일대의 실제 광역 기복을 게임과 로봇 주행 시험에 반영하기 위해 Copernicus GLO-30 수치표면모델을 가공했습니다. 건물과 수목의 흔적이 남을 수 있습니다. 0.25 m 단위 저장과 촘촘한 메시가 원본의 실측 정확도를 높여 주지는 않습니다. 실제 경사로, 교량 상판, 하천 수심, 계단 및 연석의 높이는 이 모델만으로 확인할 수 없습니다.

| 항목 | 값 |
|---|---|
| 원본 | Copernicus DEM GLO-30, AWS 2021 COG |
| 범위 | 북위 37.2~37.9°, 동경 126.6~127.4° |
| 격자 | 2,881열 × 2,521행, 1각초 |
| 기준점에서의 간격 | 동서 약 24.54 m, 남북 약 30.83 m |
| 좌표와 높이 | WGS84 위경도, EGM2008 기준 근사 표고(m) |
| 앱 기준점 | 북위 37.57245°, 동경 126.97688° |
| 원본 타일 | [N37E126](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E126_00_DEM/Copernicus_DSM_COG_10_N37_00_E126_00_DEM.tif), [N37E127](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E127_00_DEM/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif) |

## 프로젝트에 복사할 파일

루트의 `exporter2.js`와 `elevation/` 폴더 전체를 같은 상대 경로로 복사하세요. 런타임에서는 `elevation/elevation.js`, `elevation/grid.js`, `elevation/attribution.js`, `elevation/terrain-export.js`를 사용합니다. JavaScript 의존성은 `earcut`, `polygon-clipping`, `fflate`입니다. 실행 중에 지도 서버나 Python을 호출하지 않습니다.

```js
import { absolute, atLatLon, demNotice } from './elevation/elevation.js';
import { exportWorld } from './exporter2.js';

const plazaM = absolute(0, 0);                   // 30.763 m
const hanM = atLatLon(37.53, 126.947);          // 3 m
const archive = exportWorld({
  name: 'seoul',
  origin: { lat: 37.57245, lon: 126.97688 },
  rect: { x0: -70, z0: -70, x1: 70, z1: 70 },
  height: absolute,
  elevationBase: 0,
  boxes: [{ kind: 'crate', x: 5, y: 1, z: 5, w: 1, d: 1, h: 1, dynamic: true }],
  markers: [{ label: '출발', x: 7, z: -15 }],
  polygons: []
});
```

`absolute(x, z)`에는 서울 기준점에서 동쪽으로 x m, 남쪽으로 z m 떨어진 전역 좌표를 입력합니다. `atLatLon(lat, lon)`은 위도와 경도를 받습니다. 격자 내부의 표고는 네 점 사이를 쌍선형 보간합니다. 범위 밖의 좌표는 가장자리에 고정하므로 해당 지역에서 시험할 때는 원자료 범위를 먼저 확인하세요.

`height`는 앱의 x, z를 입력받아 내보낼 지면의 Z를 반환합니다. `elevationBase`는 Z가 0일 때의 해발고도입니다. 다른 기준점을 사용하는 소규모 장면에서 x, z가 해당 장면에 상대적일 경우 `height: (x,z) => absolute(x+dx,z+dz)-base`로 설정하고 `elevationBase: base`를 넘깁니다. 이때 origin에는 해당 장면의 기준 위경도를 사용합니다.

- 상자와 지점의 y는 기본적으로 지면 기준 높이입니다. 이미 표고를 더했다면 해당 객체에 `absoluteY: true`를 지정하세요. 최상위에 지정할 경우 상자와 y가 있는 지점에 공통 적용됩니다. 지점에 y가 없으면 지면을 따릅니다.
- 건물의 bottom과 top은 지면 기준입니다. 경사지에서는 기초를 가장 낮은 외곽점까지 연장합니다. 개별 폴리곤에 `absoluteY: true`를 지정하면 입력값을 그대로 씁니다.
- 도로, 보행로와 도색은 지면의 삼각형 경계로 잘라 표시합니다. `crossing: true`는 지면에서 최소 4 cm 높이의 **표시용** 레이어입니다.
- 구역 중앙을 수평 원점으로 두고 동쪽 +X, 북쪽 +Y, 위쪽 +Z를 사용합니다. 지형 표본 간격은 기본 10 m를 목표로 하며 각 방향 최대 144칸입니다. 실제 간격과 Z 범위는 ZIP의 scene.json에 기록됩니다.
- `height`가 없거나 `name: 'factory'`이면 평평한 바닥을 내보냅니다. Nav2는 정적 장애물을 평면에 투영한 점유 지도입니다. 급경사나 수면은 별도 비용 지도로 처리하세요.

## 재생성과 검사

```sh
python3 -m pip install numpy==2.3.5 scipy==1.17.0 rasterio==1.5.2
python3 elevation/build.py /tmp/roam-dem-cache --output /tmp/rebuilt.js
cmp elevation/grid.js /tmp/rebuilt.js
mkdir -p /tmp/roam-dem-test
node elevation/test.mjs /tmp/roam-dem-test
python3 export-support/validate.py /tmp/roam-dem-test/*.zip
```

원본 해시는 build.py에서 검사합니다. 원본 두 타일을 연결하고 저지대는 5×5 형태학적 열기와 가우시안 평활화, 산지는 약한 필터로 처리합니다. 일부 저지대 수면의 0.5 m 단위 평탄 구간을 찾아 물가 기복을 줄였습니다. 이 처리는 수계를 정확히 분류하지 않으며 해발 0 m 아래는 0 m로 제한합니다. 이후 0.25 m 단위의 정수로 양자화하고 두 축의 차분을 바이트 평면으로 나눠 gzip으로 압축했습니다. 압축 라이브러리 버전에 따라 파일 바이트가 달라질 수 있습니다. 압축 전 표고 격자(리틀엔디언 int16, 북쪽 행부터)의 SHA-256은 `603935e477a2c99b111db773b00c7b4223d1517d9b77c46025ede25f9430db58`입니다.

## 출처와 사용 조건

[Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65) · [AWS 공개 데이터](https://registry.opendata.aws/copernicus-dem/) · [수직 기준](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM.html) · [사용 조건 원문](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf)

표고 자료에는 Copernicus의 사용 조건이 적용됩니다. 가공한 표고를 제공하거나 공개할 때 아래 출처 및 면책 고지를 함께 표시하세요. 앱에서 `demNotice`로 가져올 수 있습니다.

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

## v0.3 연석과 횡단보도

`curbs.js`는 보도 가장자리에 폭 18 cm, 중심 기준 기본 높이 16 cm의 연석을 배치합니다. 이 높이는 훈련용 설정값입니다. 도로 옆으로 평행 이동한 보도는 도로 쪽 가장자리를 사용합니다. 별도 매핑된 보도는 주변 도로와 방향과 간격이 맞아야 연석을 만듭니다. 광화문광장 중심 구역의 세종대로 양쪽은 별도로 정한 보도선에 맞춥니다. 교량, 매우 짧은 선분과 도로 접속부 일부는 생략합니다.

각 연석은 여러 개의 고정 상자로 구성합니다. 횡단보도 너비에 양옆 65 cm씩 여유를 더해 통행부를 비우고, 양쪽 약 1.6 m 구간에서 짧은 상자로 높이를 단계적으로 줄입니다. 횡단보도 통행부는 지형과 같은 높이이며 보도 전체가 솟아 있지는 않습니다. 유모차, 휠체어, 로봇의 실제 바퀴가 경사로를 타고 오르는 역학을 확인하려면 도로와 보도 면을 별도 측량하고 해당 기체의 바퀴·서스펜션 모델을 추가해야 합니다.

- `scene.boxes`의 `kind === 'curb'`가 화면, Rapier, 경로 탐색과 내보내기에 공통으로 사용됩니다. 2차원 경로 탐색 격자에서 좁은 통로는 여유 폭 때문에 막힐 수 있습니다.
- `scene.curbCuts`는 통행부의 중심 x·z, 연석 방향 yaw, 폭 w(m), 도로 쪽 부호 roadSide를 저장합니다. 같은 통행부의 양쪽 연석을 각각 기록합니다. 인접한 건물, 교통이나 보행자까지 검사해 통행을 보장하는 정보는 아닙니다.
- 25개 자치구의 기본 시작점별 1 km × 1.24 km 구역 중 24곳에서 연석이 생성됩니다. 강동구 기본 시작 구역에는 적용 가능한 보도 정보가 없습니다. 이 비율은 서울시 전체 연석의 재현율을 뜻하지 않습니다.

## 하향 라이다

`sim.sample(true).groundLidar`는 기본 수평 스캔 외에 아래쪽을 보는 120개 광선을 한 회 발사합니다. 하향 스캔만 따로 읽으려면 `sim.groundScan()`을 호출합니다. `sim.sample()` 기본값과 제어 정책의 입력은 그대로 유지합니다.

| 필드 | 의미 |
|---|---|
| `originHeightM` | 로봇 하단 위치 `sim.pos.y`에 더하는 높이 0.42 m |
| `tiltDownDeg` | 세계 수평면 기준 아래쪽 6° |
| `maxRangeM` | 최대 빗거리 12 m |
| `rangesM` | 광선별 첫 충돌까지의 빗거리(m). 미검출은 12 m |
| `labels` | 같은 인덱스의 충돌체 분류. 지면 `ground`, 연석 `curb`, 나머지 `obstacle`, 미검출 `none` |

인덱스 0은 정면입니다. 위에서 보아 왼쪽으로 3°씩 돌아 30은 왼쪽, 60은 뒤, 90은 오른쪽입니다. 수평거리는 빗거리에 cos(6°)를 곱한 값입니다. 자기 몸체를 제외하고 건물, 보행자와 동적 물체도 검출합니다. 라벨은 시뮬레이터의 정답 정보입니다. 센서 오차나 반사 특성을 넣지 않았습니다. 단일 각도이므로 매우 가까운 연석 위로 광선이 지나가거나 내리막에서 지면이 보이지 않을 수 있습니다.

평평한 실습장 중앙의 정면 하향 광선은 약 4.018 m에서 바닥을 만납니다. 광화문광장 x=12.1 m에서 동쪽을 향하면 z=−9 m에서 연석까지 3.1434 m, z=−15 m에서 횡단보도 지면까지 4.4493 m로 측정됩니다. 기본 지형과 보행자 0명 조건입니다.

자동 주행에는 수평 라이다의 현재 방향과 0.18초 뒤 예상 방향을 기준으로 한 감속 제한을 추가했습니다. 차체 반경에 14 cm를 더하고 반응 시간 0.14초, 제동 감속도 7.5 m/s²를 가정합니다. 하향 라이다의 분류 라벨은 사용하지 않습니다. 급격한 방향 전환이나 이동 물체 충돌을 모두 방지할 수는 없습니다.

## 사용 권한이 있는 지역 DEM 연결

기본 배포본에는 별도 고해상도 실측 지형을 넣지 않았습니다. 한 구역의 단일 밴드 GeoTIFF를 프로젝트에 적용하려면 좌표계가 기록되어 있고 높이가 EGM2008 기준 미터 단위인지 확인합니다. 변환기는 수평 좌표를 재투영하고 표고값에 메타데이터의 scale과 offset을 반영합니다. 다른 수직 기준면의 값은 사전에 변환해야 합니다. 현지 측량 자료의 기준면과 GLO-30의 건물·수목 영향을 대조한 뒤 경계에서 급경사가 생기는지 확인하세요.

아래 예시는 서울 기준점에서 동쪽으로 x, 남쪽으로 z가 늘어나는 앱 좌표를 사용합니다. 입력 파일명, 출처와 이용 조건을 실제 자료에 맞게 바꾸세요. 4개 경계값은 차례로 x 최소, z 최소, x 최대, z 최대이며 모두 10 m 배수입니다. 좌표 변환은 x = (경도 − 126.97688) × 88342, z = (37.57245 − 위도) × 110993입니다.

```sh
python3 -m pip install numpy rasterio
python3 elevation/patch.py survey.tif --bounds -120 -160 120 160 \
  --step 5 --datum EGM2008 --credit "자료 제공 기관과 연도" \
  --license "해당 자료의 이용 조건" --output local-dem.js
cp elevation/override.js original-dem.js
cp local-dem.js elevation/override.js
npm run build
```

결과를 되돌리려면 `original-dem.js`를 `elevation/override.js`로 복원하고 다시 빌드합니다. 변환기는 이미 존재하는 출력 파일을 덮어쓰지 않습니다. 고도 데이터는 웹 번들과 지도 내보내기에 반영됩니다. 공유 전 허용 범위와 출처 표기 조건을 확인하세요.

- 격자 간격은 2, 5, 10 m 중 선택하며 기본값은 5 m입니다. 120만 표본 이내로 제한합니다. 높이는 cm 단위로 반올림합니다. 재표본화만으로 원자료의 정확도가 높아지지는 않습니다.
- 바깥 경계와 NoData 주변은 10 m에 걸쳐 기본 지형과 섞습니다. 훈련장 천이 구간을 포함하도록 여유 있게 잘라 주세요. 바깥쪽은 기존 10 m 지형 삼각형을 세분화해 유지합니다.
- 적용 구역과 겹치는 장면은 전체 지형 망을 선택한 간격으로 구성하므로 CPU와 메모리 사용량이 늘어납니다. 2 m 간격에서는 기본 장면보다 지표 삼각형이 25배 많습니다. 내보내기는 축당 최대 144칸이므로 2 m 간격을 유지하려면 각 축을 288 m 이내로 자릅니다.
- `absolute()`와 `atLatLon()`은 기본 GLO-30 자료를 조회합니다. 지역 DEM을 적용한 실제 앱 표고는 `layout('seoul').height(x,z)` 또는 `topography(bounds).height(x,z)`로 확인합니다. ZIP의 `scene.json`에 `terrain.elevationPatch`로 자료 출처, 적용 범위, 표본 간격을 기록합니다.

## 독립 재현 검사

```sh
node elevation/test-curbs.mjs
node elevation/test-ground-lidar.mjs
python3 elevation/test-patch.py
```

첫 검사는 광장 횡단보도 통과와 연석을 향한 의도적 충돌을 4개 이동 모드에서 검사하고 내보낸 점유 격자와 충돌 형식을 점검합니다. 두 번째는 바닥·연석·방호벽의 빗거리, 각도 인덱스와 기존 관측값 보존을 확인합니다. 세 번째는 임시 GeoTIFF에 만든 경사면을 이용해 재투영, 구멍 처리, 경계 혼합, 경사와 ZIP 표고를 검사합니다. 실측 정밀도 시험은 별도로 필요합니다.
