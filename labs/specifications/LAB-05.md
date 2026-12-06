# LAB-05　Three Types of Uncertainty

## 教育目的と読者

状態・パラメータ・モデル構造に関する情報獲得を、同じ単位で別々に測る。 対象はEntry / Middle。

## 画面構成と操作

三つのタブとセンサー一覧。2値の事後を並べ、パラメータはBetaの事前・事後を表示。精度の数理的な違いは詳細欄。

inspect／calibrate／probe_ruleを選択。タブごとの初期値はEXP05 config。クリックで観測0/1を固定、任意の観測抽出は別操作。パラメータに対する観測は各センサーのtrue_parameter。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| reliability | 選択センサーの信頼度 | 0.96 | 0.5 | 1 | 0.01 |
| alpha | Beta α | 25 | 0.1 | 50 | 0.1 |
| beta | Beta β | 25 | 0.1 | 50 | 0.1 |

## 数理モデルと出力

状態/構造は2値チャネルと一様事前で I=H(p(o))−E H(A)。Beta-Bernoulliはp=α/(α+β)、E[H(Bernoulli θ)]=ψ(α+β+1)−pψ(α+1)−(1−p)ψ(β+1)。観測yで(α+y,β+1−y)。

センサー×未知量の表を表示し、最大を「この問いで最も情報的」と記す。確率曲線はBeta密度の端点を評価せず、比較用の数表には平均と集中度を出す。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
選択した未知量とセンサーごとにIGを評価。観測を選んで事後を一度更新。別タブの値は変えない。最適センサーは同一の未知量に対してのみ比較。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

三つのデフォルトで最も情報的なセンサーが変わる。α=βのまま濃度を下げ、平均が同じでもパラメータ情報量が増えることを調べる。

## エラー・乱数・移植

三つの独立課題のMIを足して同時学習の情報としない。JS digammaは正の引数に漸化式ψ(x)=ψ(x+1)−1/xをx≥16まで適用後、対数とベルヌーイ漸近展開をx⁻¹⁰まで使う。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-05.json)

元実験 EXP05。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-006, EQ-027, EQ-028, EQ-029, EQ-031。論文 AI-P010, AI-P016, AI-P040, AI-P056。Evidence AI-E010。

## 受入テスト

- 数値ケース `sensor_0、sensor_1、sensor_2、sensor_3、sensor_4` を [期待値](../expected_outputs/LAB-05.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
