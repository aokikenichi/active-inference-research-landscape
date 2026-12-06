# LAB-07　Planning Scalability

## 教育目的と読者

開ループ全探索とビームの評価回数・選択・近似差を見る。 対象はMiddle / AI Engineering。

## 画面構成と操作

入力、木の段ごとの探索、最良経路、件数とG差、参考時間。読める範囲で木を一部だけ描画し、展開総数を明示。

同一モデルプリセットで比較。決定論的なfixtureの遷移を共有し、「近似差が出る例」を選べる。実行／中止。CSVは実施した実験と見分けられるヘッダを持つ。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| action_n | 行動数 | 3 | 2 | 4 | 1 |
| horizon | 計画段数 | 4 | 1 | 6 | 1 |
| width | ビーム幅 | 3 | 1 | 64 | 1 |

## 数理モデルと出力

候補の端点はA^H。各節点で次の信念B[a]b、観測A b、段階EFEを加算。全列挙は全ての子を保持し、beamは各段の累積Gの昇順で上位k件。近似差=G_beam−G_exact。

候補の終端数と中間を含む評価数を別表示。近似差と同時に一致した場合を表示。実行時間は端末に依存し、固定値としての期待出力には含めない。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
初期層はpriors・空経路・score0。親順、行動ID順で列挙し、安定ソート。最小の終端を返す。事前にHとAから評価上限を求める。最大5460回の全列挙とビーム小計。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

H=1で全列挙と幅1が一致する。beam_fullで全候補と一致。positive_regretでは計算が減っても解が悪くなりうる。

## エラー・乱数・移植

行動分岐の観測条件は展開しない開ループ。原論文のAcTやSophisticated Inferenceの再現とは区別。Web Workerでキャンセルと応答の旧版破棄を行う。予算超過時は操作範囲を表示。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-07.json)

元実験 EXP07。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-018, EQ-019, EQ-035, EQ-036。論文 AI-P017, AI-P054, AI-P075。Evidence 関連カードなし。数理と教材の結果を扱う。

## 受入テスト

- 数値ケース `first_step、default、beam_full、limit、positive_regret` を [期待値](../expected_outputs/LAB-07.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
