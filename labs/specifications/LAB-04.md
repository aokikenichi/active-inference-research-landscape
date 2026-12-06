# LAB-04　RL vs Active Inference

## 教育目的と読者

報酬・情報・モデル知識を揃えた比較と、オンライン学習の比較を読めるようにする。 対象はMiddle / AI Engineering。

## 画面構成と操作

共通課題と比較条件を表の上に表示。タブは「既知モデル・期待値」と「試行とQ学習」。表示は得点、観測回数、成功、獲得できる情報。

Random、Greedy、ε-greedy Q、Bayes reward、Bayes information、Active Inferenceを表示。cueだけに重みを付ける情報ボーナスを比較タブで追加。実行と中止、詳細条件表示。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| reliability | 手がかり信頼度 | 0.85 | 0.5 | 1 | 0.01 |
| prior_r | 右側の事前 | 0.6 | 0 | 1 | 0.01 |
| cost | 手がかり費用 | 0.2 | 0 | 1 | 0.01 |
| preference_scale | 選好の強さ | 3 | 0 | 8 | 0.25 |
| info_weight | 情報ボーナス | 0.5 | 0 | 2 | 0.05 |
| alpha | 学習率 | 0.14 | 0.01 | 1 | 0.01 |
| epsilon | 探索率 | 0.12 | 0 | 1 | 0.01 |
| episodes | 試行数 | 150 | 1 | 240 | 1 |
| runs | 反復数 | 32 | 1 | 128 | 1 |

## 数理モデルと出力

報酬=hit−cost×sense。Bayes rewardは期待報酬、Bayes informationは期待報酬+λ×全情報、cue-onlyは期待報酬+λ×cue MI。AIFはG最小。Qは終端のQを先に更新し、その値から初手Qを更新（割引率1）。

同一試行の成功、得点、cue回数を出す。既知モデル群は解析的に候補ごとの期待値を表示。反復の95%区間は平均近似の種別と標本単位を表示。Q学習の訓練中成績と固定方策の期待値を別軸に置く。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
新規試行で全手法に同じ潜在側・潜在cueを生成し、実際にcueを取った手法にだけ観測を開示。Qは反復ごとに0から。決定論的比較は最良スコアとの差が1e-12以内の候補のうち、POLICIESに掲載された最初を使用。乱数のつまみは同一入力で再生可能。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

情報の重み0で二つのBayesベースラインの選択が一致する場合を確認。cueのない試行ではQにcueを渡さない。費用が大きい場合に探索が減る条件を確認する。

## エラー・乱数・移植

AIFの情報量に終端フィードバックも含む。オンラインQだけモデルと事前情報なし。優位性の検証に使える公平設計とは別。オンラインと既知モデルの比較を明示。コスト≠選好logit尺度。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-04.json)

元実験 EXP04。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-014, EQ-019, EQ-020, EQ-021, EQ-025。論文 AI-P045, AI-P062, AI-P063。Evidence AI-E002, AI-E003。

## 受入テスト

- 数値ケース `default、free_and_informative、no_information、expensive、q_after_cue、q_after_skip` を [期待値](../expected_outputs/LAB-04.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
