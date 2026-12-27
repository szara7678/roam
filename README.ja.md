# ROAM · 実際の地図を使ったロボット走行シミュレーター

**[3D シミュレーターを開く](https://szara7678.github.io/roam/)** · [操作動画を見る](https://szara7678.github.io/roam/tour.html) · [English](README.md) · [한국어](README.ko.md)

[![地図での場所選びから走行テストまで](docs/live.webp)](https://szara7678.github.io/roam/tour.html)

ソウルの地図で出発地点を選び、ロボットを切り替えて歩行者や障害物を配置します。WASD で走行を記録し、そのデータで学習したモデルに目的地を指定できます。操作画面は韓国語です。

## まずは二つの事例を比較

同じ歩行者60人の動きに対し、ROAM-RL と、学習した速度制限を追加した ROAM-Fusion がどう動くかを比較できます。スライダーで接触直前まで戻し、速度の変化を確認してください。

| 条件 | RL | Fusion |
| --- | --- | --- |
| [濡れた路面・積載9 kg](https://szara7678.github.io/roam/demo.html?seed=12156) | 6.83秒で接触 | 11.82秒で到着 |
| [乾いた路面・積載2 kg](https://szara7678.github.io/roam/demo.html?seed=12106) | 8.93秒で到着 | 7.05秒で接触 |

二つの事例では歩行者の軌跡も変わります。路面だけの効果は判断できません。

## 実験範囲

ソウルの4地点で5種類の状況、各100シード、5方策を組み合わせて計10,000回走行しました。RL の到着率は61.85%、Fusion は62.20%でした。差の近似95%信頼区間は−0.46～+1.16ポイントで、明確な優位性は確認できませんでした。

実験は AntBot の平面運動モデルと合成センサーを使用しています。3D映像は走行軌跡の再生です。実機での安全性は検証していません。

Node.js 24 で `npm ci`、`npm run build`、`npm test` の順に実行します。比較は `dist/demo.html`、自由走行は `dist/index.html` を開いてください。

[実験データ](reports/v12.json) · [ライセンスとデータ出典](NOTICES.txt) · [開発への参加](CONTRIBUTING.md)
