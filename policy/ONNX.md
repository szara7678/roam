# 학습한 주행 정책을 불러오는 방법

브라우저는 `roam-v1` JSON의 가중치로 주행 명령을 계산합니다. 학습한 신경망이 아래 입력·출력 순서와 일치하면 프로젝트 루트에서 한 번 변환한 뒤 앱의 정책 선택 창에서 `actor.json`을 여세요. Python과 ONNX는 변환과 검사 때만 사용합니다.

```sh
python3 -m pip install onnx==1.24.0
python3 policy/from_onnx.py actor.onnx actor.json --name "서울 주행 01"
```

출력 파일이 이미 있으면 새 이름을 지정하세요. 변환기는 모델을 실행하지 않고 가중치를 읽습니다. 외부 데이터 파일을 참조하는 모델은 거절합니다.

## 관측값과 명령

주행 중 전역 경로의 다음 경유점과 모의 거리 센서로 0.1초마다 입력 한 행을 구성합니다. 거리 단위는 m, 각도 단위는 rad입니다. 센서의 0번 광선은 정면이고 왼쪽으로 3°씩 증가합니다. 음수 인덱스는 120을 더해 읽습니다.

| 입력 순서 | 값 | 정규화 |
|---|---|---|
| 0 | 다음 경유점까지의 방향 오차, 왼쪽이 양수 | −π부터 π로 감싼 후 π로 나눔 |
| 1 | 다음 경유점까지의 직선거리 | 5로 나누고 최대 1 |
| 2 | 정면 최솟값, 광선 −5부터 +5 | 6으로 나누고 최대 1 |
| 3 | 왼쪽 최솟값, 광선 +6부터 +25 | 5로 나누고 최대 1 |
| 4 | 오른쪽 최솟값, 광선 −25부터 −6 | 5로 나누고 최대 1 |

첫 출력은 전진 속도 비율로 0~1에 제한됩니다. 로봇과 장소의 속도 상한을 적용하고 경유점 거리와 전방 여유 공간에 따라 추가 감속합니다. 둘째 출력은 회전 속도 비율로 −1~1에 제한한 뒤 2.3 rad/s를 곱합니다. 양수는 좌회전입니다. 실제 계산은 `nav.js`의 `drive`와 `infer`에 있습니다.

이 인터페이스는 평면 주행용입니다. 영상이나 관절 상태를 입력받는 모델, 휴머노이드 보행 관절 제어기, 로봇팔 조작 정책에는 별도 관측·제어 연결이 필요합니다. 텐서 크기가 같아도 학습 당시 값의 순서, 단위 또는 정규화가 다르면 동작이 달라집니다.

## 지원하는 구조

- 단일 표준 ONNX opset 13 이상, 설치된 ONNX가 해석할 수 있는 버전이어야 합니다. 파일 상한은 8 MiB입니다.
- float32 입력 하나 `[N, 5]`, 출력 하나 `[N, 2]`를 사용합니다. 배치 크기는 고정값 또는 기호가 가능합니다.
- 최대 12개의 순차 완전연결층, 층당 최대 256개 출력, 각 층 뒤에 선택적으로 ReLU 또는 Tanh를 한 번 적용합니다.
- `Gemm`은 `transA=0`, `transB=0` 또는 `1`, `alpha=beta=1`을 지원합니다. `MatMul` 뒤에는 편향용 `Add`를 하나 붙일 수 있습니다. 편향은 출력 수가 K일 때 `[K]` 또는 `[1,K]`입니다. 고정된 가중치 행렬의 전치도 처리합니다.
- 모든 매개변수는 모델 파일 안의 initializer여야 합니다. 분기, 잔차 연결, 활성 함수 연속 적용, 외부 가중치, 추가 연산과 미사용 노드는 거절합니다.

PyTorch에서 학습한 `actor`가 위 형식의 순차 모델이라면 다음과 같이 가중치를 하나의 파일로 내보낼 수 있습니다. 이 단계는 PyTorch와 해당 ONNX 내보내기 도구가 설치된 학습 환경에서 실행합니다.

```python
import torch

actor.eval().cpu().float()
torch.onnx.export(
    actor, (torch.zeros(1, 5),), "actor.onnx",
    input_names=["obs"], output_names=["action"],
    opset_version=18, dynamo=True, external_data=False,
    keep_initializers_as_inputs=False,
)
```

## 수치 검사

```sh
python3 policy/test_from_onnx.py
```

Node 24와 Python에서 실행합니다. 포함된 `local.json`의 학습 가중치로 두 종류의 ONNX 그래프를 만들고, 그래프마다 입력 256개에 대해 ONNX ReferenceEvaluator와 변환 전후의 계산을 비교합니다. 앱의 `nav.js`도 직접 호출해 출력 제한이 적용된 결과를 확인합니다. 미지원 연산과 외부 가중치 및 분기 그래프를 거절하는지도 검사합니다. 이 검사는 예제의 수치 일치 여부를 확인합니다. 개별 로봇 정책은 동일한 목적지와 장애물 조건에서 도달 여부, 접촉 횟수와 소요 시간을 별도로 비교하세요.

[PyTorch ONNX 내보내기](https://docs.pytorch.org/docs/stable/onnx_export.html) · [ONNX Gemm](https://onnx.ai/onnx/operators/onnx__Gemm.html) · [ONNX ReferenceEvaluator](https://onnx.ai/onnx/api/reference.html)
