# 서울 전역 지도 데이터

서울특별시와 25개 자치구의 경계, 도로·보도·횡단보도·교량, 건물 외곽선, 한강·공원 등을 담은 오프라인 지도입니다. 사용자가 고른 작은 구역을 한 번에 읽을 수 있도록 나눴습니다.

**© OpenStreetMap contributors** · [출처 · 저작권](https://www.openstreetmap.org/copyright) · [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

지도 데이터베이스인 `seoul.bin`, `districts.json`, `overview.json`, `metadata.json`은 ODbL 1.0으로 배포합니다. 프로그램의 코드 라이선스와 구분합니다. 다시 배포할 때는 출처·라이선스 표시, 동일조건 및 데이터 제공 의무를 확인하세요. [게임 및 시뮬레이션의 표시 안내](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations)도 참고할 수 있습니다.

## 출처와 범위

- [BBBike 서울 OSM 지역 추출본](https://download.bbbike.org/osm/bbbike/Seoul/)의 PBF 헤더에 기록된 기준 시점은 2026년 12월 19일 00시 UTC입니다. 개별 객체가 조사된 날짜는 서로 다릅니다.
- [서울특별시 경계](https://www.openstreetmap.org/relation/2297418)와 자치구 경계 25개를 추출했습니다. 구역을 시 경계에서 잘라도 주변이 끊기지 않도록 경계 밖 약 850 m까지 걸치는 객체도 수록했습니다.
- 서쪽 한강 다중 폴리곤은 지역 추출본만으로 닫히지 않아 2026년 12월 26일 [OSM API에서 한강 관계 전체](https://api.openstreetmap.org/api/0.6/relation/152336/full)를 보충했습니다. 해당 관계는 버전 55입니다.
- 자치구별 시작 좌표는 지역의 주요 역 근처 보행로나 자전거길에서 골랐습니다. 종로구는 광화문광장 안입니다. 건물·장애물 위치에 따라 앱의 실제 시작 위치에 약간의 차이가 있을 수 있습니다.
- 좌표는 WGS84 위·경도를 광화문 부근의 고정 축척으로 환산했습니다. x는 동쪽, z는 남쪽입니다. 북쪽은 −z입니다. 고도는 별도 지형 자료에서 읽습니다.

```text
x = (경도 − 126.97688) × 88342
z = (37.57245 − 위도) × 110993
```

## 이 판에 들어 있는 객체

아래 수는 서울 경계 주변 여유 지역을 포함하며, 면을 타일 경계로 분할하기 전의 집계입니다. 주행 가능성을 보증하는 수치가 아닙니다.

| 분류 | 개수 | 의미 |
| --- | ---: | --- |
| 건물 | 179,128 | 높이 태그 29,621개, 층수 환산 16,089개, 유형·면적으로 추정한 건물 133,418개 |
| 길 | 139,655 | 차도·보행로·자전거길 등 선형 데이터. 이 중 서비스 도로 30,598개, 교량 태그 5,394개 |
| 보행로 | 34,570 | `highway=footway` 선 수. 이 중 명시적으로 보도라고 기록된 `footway=sidewalk`는 9,546개 |
| 차도에 보도 존재 수록 | 724 | 차도 좌측·우측·양측의 보도 태그. 별도 중심선을 갖는 보도와 중복될 수 있음 |
| 횡단보도 | 선 9,098개, 점 14,226개 | 한 횡단보도가 여러 선과 점에 걸칠 수 있어 두 수를 더하지 않음 |
| 녹지 및 포장면 | 녹지 7,792개, 광장 1,082개 | 산림·공원·정원과 보행 광장 등 |
| 물과 나무 | 수면 587개, 나무 6,557개 | 하천·연못·분수와 나무 위치 |

OSM에 없는 안길, 접근 제한, 공사 상태, 실내, 보도 단차, 실제 건물 외관과 신호 주기는 불완전합니다. 원 지도에 폭이 있으면 우선 사용하고, 없으면 차로 수 또는 도로 유형으로 폭을 추정합니다. 면과 선은 용도에 따라 약 0.11~0.42 m 허용 오차로 단순화한 뒤 0.1 m 격자로 반올림했습니다. 이는 저장 정밀도이며 현장 측량의 정확도를 뜻하지 않습니다. 지하로 태그된 길은 제외합니다. 교량 태그·층위가 있어도 상판 높이와 교각의 실제 형상은 제공하지 않습니다.

## 사용 방법

프로젝트 루트에서 먼저 npm 의존성을 설치합니다. 아래 코드는 프로젝트 루트의 ES 모듈에서 실행하는 예입니다.

```js
import { readFileSync } from 'node:fs';
import { decode, metadata } from './citydata/decode.js';
const bytes = readFileSync('citydata/seoul.bin');
const local = decode(bytes, [-500, -620, 500, 620]);
console.log(metadata(bytes).tileCount, local.roads.length);
```

`decode`는 `Uint8Array`와 `[x최소,z최소,x최대,z최대]`를 받습니다. 반환 좌표는 광화문 원점 기준이며 구역을 바꾸어도 유지됩니다. 타일 경계에 걸친 객체를 중복 제거하고, 요청 사각형에 맞춰 자릅니다. 큰 물·녹지 면은 경계에서 여러 개로 나뉠 수 있습니다.

- `buildings`, `roads`, `areas`, `walls`는 각 객체의 점 배열 `p`와 선택적인 이름 `n`을 제공합니다. 면의 `holes`는 한강의 섬이나 건물 안뜰 같은 내부 고리입니다.
- 길의 `t`는 OSM의 도로 유형이며 `w`는 전체 폭(m)입니다. `footway`, `crossing`, `sidewalk`, `sidewalkLeft`, `sidewalkRight`, `surface`, `bridge`, `layer` 등은 원본에 있을 때 포함됩니다. 횡단보도 점은 별도 `crossings`로 반환합니다.
- `districts.json`에는 구 이름 `n`, 경계 `p`, 대표 장소 `station`, 시작 위치 `x,z,lat,lon`이 있습니다. `overview.json`은 시 경계와 주요 도로·녹지·물을 단순화한 개요 지도입니다. 이 두 파일의 경계는 지도 표시용으로 단순화되어 있습니다.
- `seoul.bin`은 처음 8바이트에 ASCII 식별자 `ROAM2MAP`을 기록합니다. 이어지는 little-endian uint32는 UTF-8 JSON 헤더 바이트 수입니다. 헤더의 `index["i,j"]`는 헤더 끝에서부터 셀별 gzip 블록의 상대 위치와 길이를 담습니다. 셀의 한 변은 1,000 m입니다. 각 셀은 JSON 배열이며 `[유형,중복제거ID,속성,차분좌표,선택적내부고리]`로 저장합니다. 나무와 횡단점은 `[유형,x,z]`입니다. 좌표는 0.1 m 단위의 정수입니다.

검증 명령은 프로젝트 루트에서 `node citydata/verify.mjs --all`입니다. 25개 구의 대표 좌표, 광화문광장·광화문, 한강·교량과 서울 경계 사각형 전체에 걸친 총 1,205개 조회의 좌표 범위와 형식을 검사했습니다.

## 갱신

앱은 동봉된 지도만으로 실행됩니다. 새 시점의 지도를 다시 만들려면 이 폴더의 작업용 복사본에서 다음 명령을 실행합니다. 원본 지도는 계속 편집되므로 재다운로드하면 결과가 달라질 수 있습니다.

```sh
python3 -m pip install osmium==4.4.0 shapely==2.2.0 numpy
curl --fail --location https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.pbf --output Seoul.osm.pbf
curl --fail --location https://api.openstreetmap.org/api/0.6/relation/152336/full --output han.osm
python3 extract.py
python3 poi.py
python3 build.py
node verify.mjs --all
```

이번 빌드에 사용한 입력의 SHA-256은 다음과 같습니다.

```text
5a1e93a989113ca3b5284712fa28af07003860d0e34c9d5ac35f71286bf0c33a  Seoul.osm.pbf
151be3b96ac4a42ca3b90eaaa229e8dbd6099dde5379f152838d041fb65029b6  han.osm
```
