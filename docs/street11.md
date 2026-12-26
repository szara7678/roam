# 광화문을 기준으로 본 v1.1의 변화

![광화문, 차량과 광장 비교. 왼쪽 v1.0, 오른쪽 v1.1](street11.jpg)

두 열은 같은 시드와 카메라 조건으로 촬영한 시뮬레이터의 소프트웨어 렌더링 화면입니다. 사진은 외형과 채광을 비교할 때만 참고했습니다. 지도와 충돌체는 별도입니다. 광화문은 측량 기반 실사 복원 단계에 이르지 않았습니다.

| 실제 거리 사진 | 장면에 반영한 부분 | 남아 있는 차이 |
|---|---|---|
| [세종대로, Yanggyeong, 2024](https://commons.wikimedia.org/wiki/File:High-rise_buildings_along_the_Sejong-daero_near_Gwanghwamun_Square.jpg) | 교보생명빌딩의 23개 층과 석재 띠, 두 갈래의 반사 유리 코어, 창틀과 서쪽 채광 | 저층 출입구와 다른 건물들의 폭, 옥상 설비가 단순화돼 있습니다. |
| [차도, Sgroey, 2024](https://commons.wikimedia.org/wiki/File:Sejong_daero_gwanghwamun.jpg) | 도로의 명암, 버스 유리와 승객, 승용차 헤드램프, 휠과 차체 반사 | 유리 반사 일부는 고정된 재질입니다. 실제 교통량과 신호 주기는 재현하지 않았습니다. |
| [보행로, Adbar, 2013](https://commons.wikimedia.org/wiki/File:Sejong-ro_pedestrian_stretch.jpg) | 얼굴 곡면, 머리카락과 외투의 재질, 보폭·발목·어깨의 연동 | 개편 전 행사 사진입니다. 얼굴 원본은 가상의 성인 세 명이며 복장과 동작에 반복이 있습니다. |
| [세종대왕상, Republic of Korea, 2025](https://commons.wikimedia.org/wiki/File:Statue_of_King_Sejong.jpg) | 손가락과 책장, 곤룡포 주름과 문양, 왕좌, 금속의 넓은 하이라이트 | 실제 조각 비례와 광택, 배경의 산 능선이 다릅니다. |
| [이순신 장군상과 도로, Tristan Surtel, 2019](https://commons.wikimedia.org/wiki/File:Sejong-daero,_Seoul.jpg) | 지면의 반사, 식재 명암과 원거리 대비 | 개편 전 모습이며 화각, 조경, 중앙분리대가 서로 다릅니다. |

웹과 CPU 렌더러가 같은 메시, 창호·의상·차량 재질, 주간 태양 벡터와 환경광 지도를 사용합니다. 실시간 WebGL은 표준 재질과 반사 셰이더, 소프트웨어 카메라는 색과 위치로 구분하는 반사 근사를 씁니다. 두 출력의 RGB는 서로 다를 수 있습니다. 조명과 광택을 계산할 때 깊이와 의미 분할의 픽셀 판정은 유지합니다. 주행 영상의 배속은 시뮬레이션 시간 기준입니다.

광화문 배경은 OSM과 고도 자료 위에 모델링한 3D 공간입니다. 일부 재질은 AI로 생성했고 비교 사진은 모델에 투영하지 않았습니다. 4,000회 시험은 카메라 감속 보조를 끄고 진행했습니다. 그래픽 변화에 따른 인식 성능은 별도로 검증해야 합니다.
