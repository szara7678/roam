# ROAM · 도시에서 배우는 로봇의 주행

[48초 홍보 영상](roam12.mp4) · [v1.1과 v1.2 주행 장면 비교](street12.jpg) · [실험 기록](../reports/v12.md)

The film was cut from software-rendered simulator frames. Titles, telemetry and graphics were added in post. The instrumental score was generated for this film. Street materials include synthetic people and façades. No camera footage of real streets is presented as simulation.

| 시간 | 장면과 재현 조건 |
| --- | --- |
| 0–16초 | 광화문광장과 세종대로에서 촬영한 자유 주행 장면. AntBot, 버스와 택시, 자전거, G1, 젖은 지면과 상가 유리. |
| 16–20초 | 동일 주행의 320×180 RGB·광축 깊이·객체 분할 화면과 120방향 LiDAR. 분할 라벨은 학습 입력에서 제외했습니다. |
| 20–28초 | 광화문 보행자 60명, 시드 12104, Fusion. 접촉 시각 7.9167초, 종료 속력 0.207 m/s. 3D 시점과 궤적, 48×24 입력으로 재현했습니다. |
| 28–34초 | 강남·홍대·여의도 각 2초. 보행자 60명, 시드 12100, 광화문에서 학습한 동일한 Fusion 모델. |
| 34–40초 | 정책당 2,000회씩 측정한 무접촉 도착률. 가로 막대 길이는 0~100% 기준입니다. |
| 40–48초 | 일몰 시점의 광장, 시뮬레이터 내보내기 형식과 공개 저장소 안내. |

자유 주행은 브라우저와 같은 View와 Rapier를 사용해 고정 시간 간격으로 촬영했습니다. 카메라를 옮겨 상공과 궤도 시점을 추가했습니다. 원본은 1280×720, 초당 20프레임입니다. 광화문 접촉 장면은 1152×648에서 렌더링했습니다. 저장소의 영상은 960×540으로 압축했습니다. 영상 속 보행자는 가상의 인물이며 상호, 차량, 가로수와 외벽은 시각적 근사입니다. 실측 디지털 트윈이나 실제 로봇의 안전성 시험으로 사용하지 마세요.

To reproduce the collision shown at 00:20, run `npm ci && npm run build`, open `dist/film12.html` and follow the replay link. The lightweight 2.5D controller consumes synthetic sensor buffers. The detailed 3D reconstruction is for visual inspection. See [the sensor transfer study](sensor12.md).

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Elevation data and additional credits are in [NOTICES.txt](../NOTICES.txt).
