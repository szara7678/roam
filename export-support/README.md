# 지도 내보내기와 형식 검사

앱이나 브라우저 없이 프로젝트 루트에서 정적 배치를 내보낼 수 있습니다. Node 24와 프로젝트 의존성을 사용합니다. 출력 경로에 같은 이름의 파일이 있으면 중단합니다.

```sh
npm ci
node export-support/export.mjs seoul city.zip
node export-support/export.mjs 강남구 gangnam.zip 4420 8150 4660 8390
node export-support/export.mjs factory warehouse.zip
node export-support/export.mjs seoul plaza.zip -75 -140 75 100
node export-support/test.mjs
```

마지막 인자 네 개는 앱 좌표계의 x 최소, z 최소, x 최대, z 최대입니다. 동쪽으로 x가, 남쪽으로 z가 증가하며 단위는 m입니다. 생략하면 전체 구역을 내보냅니다. 시뮬레이션 중 추가한 장애물은 앱에서 내보낼 때 포함할 수 있습니다.

## 선택 검사

```sh
python3 -m pip install usd-core==26.11
python3 export-support/validate.py city.zip warehouse.zip plaza.zip
unzip -d city city.zip
gz sdf -k city/world.sdf
```

기본 Python 검사는 ZIP, XML, 맵 크기, OBJ 상대 경로를 확인합니다. usd-core가 설치되어 있으면 OpenUSD로 스테이지와 물리 속성, 메시 토폴로지를 확인하고 설치된 검증기를 실행합니다. gz 명령을 쓸 수 없는 경우 시스템에 설치된 libsdformat 개발 패키지에 맞춰 다음 예시의 버전 번호를 바꾸면 됩니다.

```sh
c++ -std=c++17 export-support/check_sdf.cc $(pkg-config --cflags --libs sdformat12) -o check_sdf
./check_sdf city/world.sdf
```

이 검사는 형식과 구조를 검증합니다. 실시간 시뮬레이션 동작은 사용하는 Gazebo 또는 Isaac Sim에서 로봇과 센서를 추가해 별도로 확인하세요. 실제 실행 방법과 좌표계는 내보낸 ZIP의 README.md에 있습니다.

## v0.3 보도 연석과 지역 지형

`scene.json`의 `curbs.source`가 `synthetic`이면 훈련용 가상 연석이 적용된 서울 지도입니다. 고정 상자의 `kind` 값은 `curb`이며 잘린 조각은 메시로 보존합니다. 높이는 보도·도로의 실측값과 다를 수 있습니다. 지도 중앙 기준 ENU 통행부 중심 `curbs.cutsENU`에는 동쪽 x, 북쪽 y, 개방 폭 openingM, Z축 회전 yaw(rad), 도로 방향의 부호 roadSide가 들어갑니다. 도로 쪽 단위벡터는 roadSide × (cos yaw, sin yaw)입니다. 보도 연석은 Nav2의 정적 점유로 내보냅니다. 통행부에 다른 물체가 있을 수 있으므로 이동 전 점유 지도를 확인하세요.

지역 표고를 적용하는 방법과 하향 라이다 관측 규격은 [지형 문서](../elevation/README.md)에 있습니다. ZIP은 지형과 충돌체를 내보냅니다. 외부 시뮬레이터의 로봇과 센서는 별도로 설정해야 합니다.
