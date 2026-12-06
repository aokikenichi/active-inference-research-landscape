# LAB-02　Understanding Free Energy

## 教育目的と読者

VFEとEFEの役割、整合条件、不一致時の補正を計算で確認する。 対象はMiddle。

## 画面構成と操作

VFEとEFEのタブ。VFEは観測・分布・証拠ギャップ、EFEは予測観測と二通りの分解。詳細でGFE・FEEFの一段例を表示。

VFEはLAB-01の標準入力を再利用。EFEは予測事後に整合／別の目標事後、結果リスク／状態リスクを切替。行列・選好はEXP02 configの固定値。GFEとFEEFは詳細パネル。

| 入力キー | 表示ラベル | 初期値 | 最小 | 最大 | 刻み |
|---|---|---:|---:|---:|---:|
| policy_state_r | 方策の右状態予測 | 0.5 | 0.01 | 0.99 | 0.01 |

## 数理モデルと出力

整合時は G=KL(q(o)∥C)+E_q(s)H(A) = −I−E_q(o)ln C。目標事後rが異なると期待KLを加える。GFEはtilted likelihood A(o|s)C(o)/Z(s)。FEEFは同一joint比較でG−H_q(O|S)。VFEの厳密未来平均はH_q(O)。

リスク・曖昧性は非負の棒、認識的価値と実用的価値は「式に足す符号」と生の量を表に示す。将来VFE・GFE・FEEFを同じ軸で比較する場合はターゲット名を表示。

## 内部状態と状態遷移

初期状態は入力既定値、空の履歴、表示可能な決定論的プレビュー。完了状態は操作履歴と結果を保持する。入力変更によって既存試行との条件が食い違う場合は初期状態に戻す。

状態は `idle → ready → running → completed`。数値エラーや不可能観測は `running → error`。各状態からリセットで既定値・履歴・乱数を初期化し `ready`。描画中に別のリクエストが来た場合は世代IDの古い応答を捨てる。

```text
validate input types, limits and finite values
initialize state from defaults or preserve current valid controls
VFEは01の計算を呼ぶ。EFEはq→q(o)とq(s|o)→H・KL→整合値→目標事後の補正。EXP02参照の preferred_state、preferred_channel、gfe_transition_prior を詳細計算の別ターゲットに使う。
return model values; render charts, accessible table and current status
```

## 操作シナリオ

q(R)=.5で整合／不一致を切替。EFEの差は期待事後KL。未来VFE平均が同じとは限らないことを確認する。

## エラー・乱数・移植

予測支持外のlog(0)はxlogy。固定行列は正の確率。丸めは表示のみ。VFEタブだけLAB-01と同じ不可能観測ガードを使う。乱数なし。

範囲外やNaNの入力は受け付けず、最後の有効値と理由を残す。比較に使用する数値の許容誤差は絶対1e-9、相対1e-8。浮動小数の微小な負数は表示上のゼロに限って丸める。計算には丸め前の値を使う。InfinityはJSONではnullに状態を併記する。

標準の再生入力のシードは42。ただしEXP04は研究に対応する試行の入力比較として20261205、EXP06/07の保存実験はそれぞれ61206と61207。ブラウザで試行する場合は符号なし32ビット整数 xorshift32（13,17,5の各シフト、ゼロシードを0x6D2B79F5へ変換）を使用し、環境は入力seed、方策は (seed XOR 0x9E3779B9) によりストリームを分ける。各出力を2^32で割って [0,1) を得る。固定照合は事前生成された一様値と行列を利用する。同点時は各ケースに記載された順序を採用する。

## Python参照と依存関係

[参照実装と再実行手順](../README.md) · [実装とfixture生成](../reference_python/build_fixtures.py) · [固定入力と期待出力](../expected_outputs/LAB-02.json)

元実験 EXP02。共通のモデル実装は [確率計算](../reference_python/experiments/common/probability.py) と [迷路](../reference_python/experiments/common/maze.py)。

数式 EQ-009, EQ-010, EQ-019, EQ-022, EQ-023, EQ-024, EQ-033, EQ-034。論文 AI-P015, AI-P016, AI-P018, AI-P040。Evidence 関連カードなし。数理と教材の結果を扱う。

## 受入テスト

- 数値ケース `efe_at_0.01、efe_at_0.05、efe_at_0.5、efe_at_0.95、efe_at_0.99、vfe_gap` を [期待値](../expected_outputs/LAB-02.json) と照合する。
- 固定入力での再生、リセット、警告後の回復、タブとキーボード、数表表示を確認する。
- 初期値・極端な値・URLからの直接アクセスで、入力、出力、説明が一致することを確認する。
