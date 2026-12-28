# ROAM · 実際の地図で試せるオープンソースのロボット走行シミュレーター

**[シミュレーターを開く ↗](https://szara7678.github.io/roam/?lang=ja)** · [60秒の紹介動画](https://szara7678.github.io/roam/film.html) · [走行モデルの比較](https://szara7678.github.io/roam/demo.html?lang=ja) · [English](README.md) · [한국어](README.ko.md)

**v1.3.1** · [大邱 ↗](https://szara7678.github.io/roam/?region=daegu&lang=ja) · [星州 ↗](https://szara7678.github.io/roam/?region=seongju&lang=ja) · [AntBot 全8コース](https://szara7678.github.io/roam/neural.html?area=daegu&lang=ja&seed=14500) · [CSV](reports/regions.csv)

[大邱の9区・郡と星州の10邑・面から出発地点を選べます。星州では建物や横断歩道のデータが少ない地域があります。](regions/README.md)

ソウル・大邱・星州の地図から出発地点を選び、6種類のロボットのうち1台を操作できます。歩行者や障害物を配置し、時間帯や路面の状態を変えてみましょう。ブラウザー上でセンサーデータを収集し、自分の走行記録からモデルを学習させ、目的地までの所要時間や接触回数を比較できます。

[![光化門広場に並ぶ6種類のロボット。クリックして紹介動画を再生](docs/watch.jpg)](https://szara7678.github.io/roam/film.html)

**対応ロボット**　Leo Rover 1.7 · TurtleBot3 Burger · TurtleBot3 Waffle Pi · ToddlerBot 2.0 · Unitree G1 · ROBOTIS AI AntBot

ヒューマノイドでは移動経路を検証できます。関節ごとの歩行制御は対象外です。

- **データ収集**　位置、速度、操舵、LiDARの記録に加え、RGB画像、深度画像、セマンティックラベルも保存できます。
- **モデル学習**　目標地点とLiDARの距離情報から速度と旋回を学習し、モデルをJSON形式で保存できます。
- **性能評価**　条件を変えて再走行するか、[ソウル4地点でのシミュレーション1万回の結果](https://szara7678.github.io/roam/results.html?lang=ja)を確認できます。

[実習例 · AntBotの22秒の走行データで学習とテストを試す](https://szara7678.github.io/roam/?example=antbot&lang=ja)

## 自分で走行して学習する

[操作動画を見る](https://szara7678.github.io/roam/tour.html)

初期表示は英語です。上部の言語メニューで日本語・英語・韓国語を選べます。走行や記録を続けながら切り替えられます。ブラウザーの保存機能が使える場合は選択を記憶します。

ソウルの地図で出発地点を選び、ロボットを切り替えて歩行者や障害物を配置します。WASD で走行を記録し、そのデータで学習したモデルに目的地を指定できます。

## まずは二つの事例を比較

同じ歩行者60人の動きに対し、ROAM-RL と、学習した速度制限を追加した ROAM-Fusion がどう動くかを比較できます。スライダーで接触直前まで戻し、速度の変化を確認してください。

| 条件 | RL | Fusion |
| --- | --- | --- |
| [濡れた路面・積載9 kg](https://szara7678.github.io/roam/demo.html?lang=ja&seed=12156) | 6.83秒で接触 | 11.82秒で到着 |
| [乾いた路面・積載2 kg](https://szara7678.github.io/roam/demo.html?lang=ja&seed=12106) | 8.93秒で到着 | 7.05秒で接触 |

二つの事例では歩行者の軌跡も変わります。路面だけの効果は判断できません。

## 実験範囲

ソウルの4地点で5種類の状況、各100シード、5方策を組み合わせて計10,000回走行しました。RL の到着率は61.85%、Fusion は62.20%でした。差の近似95%信頼区間は−0.46～+1.16ポイントで、明確な優位性は確認できませんでした。

実験は AntBot の平面運動モデルと合成センサーを使用しています。3D映像は走行軌跡の再生です。実機での安全性は検証していません。

Node.js 24 で `npm ci`、`npm run build`、`npm test` の順に実行します。比較は `dist/demo.html`、自由走行は `dist/index.html` を開いてください。

[実験データ](reports/v12.json) · [ライセンスとデータ出典](NOTICES.txt) · [開発への参加](CONTRIBUTING.md)

