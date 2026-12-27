# ROAM · 実際の地図を使ったロボット走行シミュレーター

[ブラウザで比較する](https://roam-seoul-lab-8621.skzosxm2.chatgpt.site/demo.html) · [English](README.md) · [한국어](README.ko.md)

[![ソウルの光化門広場を走る AntBot](docs/roam-demo.gif)](https://roam-seoul-lab-8621.skzosxm2.chatgpt.site/demo.html)

ROAM は都市の地図を使い、移動ロボットの走行方策を学習・評価するオープンソースのシミュレーターです。比較デモは登録もインストールも不要です。比較画面は英語と韓国語、詳細画面は韓国語で利用できます。

## まずは二つの事例を比較

同じ歩行者60人の動きに対し、ROAM-RL と、学習した速度制限を追加した ROAM-Fusion がどう動くかを比較できます。スライダーで接触直前まで戻し、速度の変化を確認してください。

| 条件 | RL | Fusion |
| --- | --- | --- |
| [濡れた路面・積載9 kg](https://roam-seoul-lab-8621.skzosxm2.chatgpt.site/demo.html?seed=12156) | 6.83秒で接触 | 11.82秒で到着 |
| [乾いた路面・積載2 kg](https://roam-seoul-lab-8621.skzosxm2.chatgpt.site/demo.html?seed=12106) | 8.93秒で到着 | 7.05秒で接触 |

二つの事例では歩行者の軌跡も変わります。路面だけの効果は判断できません。

## 実験範囲

ソウルの4地点で5種類の状況、各100シード、5方策を組み合わせて計10,000回走行しました。RL の到着率は61.85%、Fusion は62.20%でした。差の近似95%信頼区間は−0.46～+1.16ポイントで、明確な優位性は確認できませんでした。

実験は AntBot の平面運動モデルと合成センサーを使用しています。3D映像は走行軌跡の再生です。実機での安全性は検証していません。

Node.js 24 で `npm ci`、`npm run build`、`npm test` の順に実行します。比較は `dist/demo.html`、自由走行は `dist/index.html` を開いてください。

[実験データ](reports/v12.json) · [ライセンスとデータ出典](NOTICES.txt) · [開発への参加](CONTRIBUTING.md)
