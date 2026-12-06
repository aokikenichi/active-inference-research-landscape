# LAB-01　Bayesian Perception

## 教育目的と読者

2値の事前と観測ノイズから厳密事後を計算する。 対象はEntry。

## 画面構成と操作

上段にホームの予想と左右の観測ボタン。下段に尤度2列、事前と事後の対比、VFE内訳を折りたたみで置く。

R/L観測切替、厳密事後／近似比較タブ。q_rightは近似タブのみ。接続時の観測はR。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| prior_r | 右ホームの事前 | 0.5 | 0 | 1 | 0.01 |
| noise | 観測反転確率 | 0.2 | 0 | 1 | 0.01 |
| q_right | 比較用の近似信念 | 0.5 | 0 | 1 | 0.01 |

## 数理モデルと出力

prior=[1−p,p]。Rの尤度は[noise,1−noise]、Lでは逆。Z=prior·likelihood。H(q)=−Σq ln q。Qが自由なとき F(Q)=−ln Z+KL(Q∥posterior)。

横棒からHの数値までキーボード順で表示する。正規化できないときは事後・VFE欄を空欄にする。厳密観測で比較分布が支持外に質量を持つ場合は「∞」と理由を表示する。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
prior, noise, observation, q_rightを保持。各入力で尤度→Z→厳密事後→entropy/VFEを更新。Z=0では更新をスキップして理由を表示。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

p=.8、noise=.2、観測Lで事後.5。noise=.5で事前に戻る。noise=.8では反対側の方がもっともらしい。

## エラー・乱数・移植

自然対数とxlogyの0処理を実装する。条件付きエントロピーが常に各結果で減るとは限らない。観測ボタンは乱数不要。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-01.json)

元実験 EXP01。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-002, EQ-004, EQ-010。論文 AI-P019, AI-P055。Evidence 関連カードなし。数理と教材の結果を扱う。

## 受入テスト

- 数値ケース `default、opposing_prior、uninformative、exact_observation、impossible、inverted、degenerate_prior` を [期待値](../expected_outputs/LAB-01.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
