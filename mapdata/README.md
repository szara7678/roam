# 서울 광화문 일대 지도

**© OpenStreetMap contributors** · [출처와 저작권 표시](https://www.openstreetmap.org/copyright) · [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

`map.json`과 `source.osm.gz`는 ODbL 1.0으로 배포합니다. 코드 라이선스와 별개입니다. 지도를 공개할 때는 OpenStreetMap 출처와 라이선스를 표시하고, 이 데이터베이스를 수정해 공개 배포할 때는 ODbL 1.0의 동일조건 및 원본 제공 의무를 확인해 주세요. [OSMF의 게임·시뮬레이션 표시 안내](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations)를 참고하시면 됩니다.

## 범위와 해석

2026년 12월 26일에 [OpenStreetMap 지도 API](https://api.openstreetmap.org/api/0.6/map?bbox=126.9711,37.5667,126.9827,37.5782)에서 받은 XML을 사용했습니다. 지도 중심은 북위 37.57245°, 동경 126.97688°입니다. 중심에서 동서 각 500 m, 남북 각 620 m로 잘랐습니다. 원본의 가장 최근 편집 시각은 2026-12-25 13:07:35 UTC입니다. 각 건물과 도로의 현장 조사일은 서로 다를 수 있습니다.

| 항목 | 건수 | 해석 |
| --- | ---: | --- |
| 건물 윤곽 | 949 | OSM 높이 태그 110건, 층수 환산 49건, 그 외 추정 790건 |
| 도로·보행로·자전거길 중심선 | 553 | 횡단보도 태그가 있는 33개 구간 포함 |
| 면 | 198 | 광장·포장면 51개, 녹지 142개, 수면·분수 5개 |
| 성벽과 나무 | 4개 선, 90개 점 | OSM에 위치가 기록된 요소만 포함 |

지형과 경사, 연석 높이, 실내, 위험 구간, 신호 주기, 차량 및 보행자 통행 허용 여부를 복원하지 않았습니다. 지하 공간과 단순 지붕은 제외하고 일부 다중 폴리곤은 외곽선만 사용했습니다. 분수와 화단은 광장 위에 별도 면으로 겹칩니다. 가장자리에서 잘린 건물과 일부 겹치는 건물이 있습니다. 높이·도로 폭·벽 두께와 외관은 시각화용 근사치가 포함됩니다. 현장 로봇에 적용하기 전에는 실측 지도와 센서로 보정해야 합니다.

## 좌표와 필드

좌표 단위는 m이며 `[x,z]`에서 x는 동쪽, z는 남쪽으로 증가합니다. 작은 영역에 맞춘 선형 근사식입니다.

```text
longitude = 126.97688 + x / 88342
latitude  =  37.57245 - z / 110993
```

- `p`는 점 배열이며 면에서는 마지막 점과 첫 점을 연결합니다. `n`은 이름, `t`는 유형입니다.
- `buildings[].h`는 높이입니다. `hs`가 `height`이면 OSM 태그, `levels`이면 층수 × 3.6 m, `estimate`이면 용도나 면적에 따른 추정치입니다.
- `roads[].w`는 전체 폭입니다. OSM 폭, 차로 수 환산, 도로 유형별 추정 순으로 정합니다. `crossing`, `lanes`, `oneway`는 관련 태그가 있을 때만 제공합니다.
- `areas`는 `plaza`, `green`, `water` 순으로 정렬되어 있습니다. `walls`는 성벽 선, `trees`는 나무 좌표입니다.

## 오프라인 재생성

원본 XML에서 필요한 선·점·관계와 태그를 골라 편집자 정보 없이 압축한 파일을 함께 제공합니다. 앱 실행에는 Python이 필요하지 않습니다. 아래 명령은 이 폴더에서 실행합니다.

```sh
python3 -m pip install shapely==2.2.0
python3 build.py --out /tmp/seoul-rebuilt.json
cmp map.json /tmp/seoul-rebuilt.json
```

Python 3.12와 Shapely 2.2.0에서 포함된 입력 파일로 재생성했을 때 JSON이 바이트 단위까지 일치했습니다. 원본 XML의 SHA-256은 `eab3f606469f14a230a22f88f92295d710a31b40e7f7c206fad14b5c46ea34b2`입니다.

최신 지도 한 건을 새 파일에 저장하려면 다음 명령을 사용합니다. OSM 편집에 따라 결과는 달라집니다. 넓은 지역이나 반복 처리에는 지역별 추출본을 로컬 XML로 준비해 `--osm`을 사용하세요.

```sh
python3 build.py --refresh --snapshot newer.osm.gz --out newer.json
python3 build.py --osm other.osm --origin 37.5665 126.9780 --bounds -500 -620 500 620 --out other.json
```

다른 지역으로 교체할 때는 앱의 별도 랜드마크, 시작점, 테스트 경로와 지도 범위도 맞춰 주세요.
