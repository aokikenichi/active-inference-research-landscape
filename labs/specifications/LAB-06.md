# LAB-06　Artificial Reasoning

## 教育目的と読者

候補仮説の情報価値とモデル誤指定による過信を体験する。 対象はMiddle / AI Engineering。

## 画面構成と操作

色は赤緑青と数字0〜2を併記。候補一覧、問い合わせフォーム、期待情報利得、事後・観測履歴、終了結果。

既知候補、候補外。手動・情報利得最大・ランダムの三モード。球色3つと答えを一つ選ぶ。開始、次の質問、候補確信表示、終了後に真の条件を開示。既知候補ID 0〜26（既定7）。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| error | 応答反転確率 | 0.04 | 0.01 | 0.49 | 0.01 |
| threshold | 候補確信の閾値 | 0.95 | 0.5 | 0.99 | 0.01 |
| max_steps | 問い合わせ上限 | 48 | 1 | 48 | 1 |

## 数理モデルと出力

規則は中央球の色ごとに参照位置を決める27通り。質問は3色の三つ組×推測色で81。P(yes|m,x)=1−error（正答）、error（誤答）。情報利得は予測yesのHからモデル条件付きHの事後平均を引く。候補外は規則7を使い、ただし色(2,1,0)のときだけ正答色を+1 mod 3に変更。

候補棒グラフと情報利得上位。全候補の値は表でアクセス可能。y軸は常に0〜1。候補外では「最大事後確率」と「候補内には正解なし」を並べる。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
一様事前。固定順で全queryのIG→決定→応答を生成→尤度で更新→閾値または上限で終了。閾値到達、候補内での真値回復、誤確定は別フラグ。未達は途中の確信として表示。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

fixture outside_ruleの固定列で誤確定を確認。終了後に例外の色列を提示する。繰り返し同じ質問を選ぶシナリオでは、確信が増えない場合を見る。

## エラー・乱数・移植

EXP06のPCG64をブラウザで再現する必要はない。固定テストは応答用一様値の配列と同点最小ID。原論文の視線移動、81候補、BMRの実装は教育用には含まれない。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-06.json)

元実験 EXP06。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-006, EQ-029, EQ-030, EQ-031, EQ-032。論文 AI-P040, AI-P056, AI-P057。Evidence AI-E030, AI-E031, AI-E032。

## 受入テスト

- 数値ケース `known_rule、outside_rule、outside_low_threshold、query_budget、uninformative_manual_query` を [期待値](../expected_outputs/LAB-06.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
