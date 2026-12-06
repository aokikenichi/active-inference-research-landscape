# LAB-03　Active Inference T-Maze

## 教育目的と読者

感覚チャネルと選択温度が方策に与える効果を区別する。 対象はEntry / Middle。

## 画面構成と操作

迷路、行動手順、信念、方策ごとの内訳の順。高度設定で内部モデルと真の環境の信頼性を分離する。

「開始」「1段進める」「結果を表示」「リセット」。方策を抽出、または利用者が指定。観測したcueを履歴に残す。モデル矛盾の処理を表示。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| reliability | モデルの感覚信頼度 | 0.88 | 0.5 | 1 | 0.01 |
| process_reliability | 環境の感覚信頼度 | 0.9 | 0.5 | 1 | 0.01 |
| prior_r | 右側の事前 | 0.65 | 0 | 1 | 0.01 |
| cost | 手がかりの費用 | 0.1 | 0 | 1 | 0.01 |
| preference_scale | 選好の強さ | 3 | 0 | 8 | 0.25 |
| precision | 方策精度 | 5 | 0 | 30 | 0.25 |

## 数理モデルと出力

A[o,s]、B[a,s_next,s]、C=softmax(c)、D、EをEXP03のcommon/maze.pyで再現。候補は直行2、cue条件付き4。Eは一様。第一段と各観測条件での第二段のGを確率で合計し、q(π)=softmax(log E−γG)。

方策・左/右の期待得点・cue情報・全情報・G・確率の表。迷路の左右には文字を付ける。真の側は結果時のみ。A/B行列は詳細。関心のある方策の分岐を開ける。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
初期信念から全候補をスコア化。開始で真の側と方策候補を別乱数で選ぶ。各段で真の遷移→真の観測→エージェントモデルで更新。予測確率ゼロの観測は例外として停止し、モデルと観測の不一致を表示。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

γ=0で一様のままGを比較。信頼度.5→1でcue情報が変わる。環境とモデルの信頼度を変え、両者の役割を比べる。

## エラー・乱数・移植

softmaxは最大値を引く。確率ゼロの分岐はスキップ。確率1の内部モデルが想定外のcueを受けた場合は再試行または設定変更への導線。歩数中の入力変更はプレビューに戻す。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-03.json)

元実験 EXP03。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-016, EQ-017, EQ-018, EQ-019, EQ-025, EQ-026。論文 AI-P015, AI-P016, AI-P019。Evidence AI-E004。

## 受入テスト

- 数値ケース `default、uninformative、perfect、uniform_policy、sharp_policy、degenerate_prior` を [期待値](../expected_outputs/LAB-03.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
