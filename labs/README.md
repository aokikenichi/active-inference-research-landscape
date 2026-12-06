# Interactive Labsの引き継ぎ

初版の公開対象はLAB-01〜07。LAB-08〜09はデータ上の拡張候補。結果の単位は自然対数のnats。比較は端末時間を除いて固定データから行う。

## 再実行

```bash
cd labs/reference_python
python -m venv .venv
. .venv/bin/activate
python -m pip install -r experiments/requirements.txt
MPLBACKEND=Agg python experiments/run_all.py
python -m unittest discover -s tests -v
python build_fixtures.py
python validation/primary_source_checks.py
```

Step 2のコード、config、共通モジュール、再実行したJSON/CSV結果、図、依存版を同梱。実時間は測定値なので再実行で変わり得る。元の実験の範囲は [実験ログ](../validation/execution_log.txt) を参照。

追加のブラウザ数値照合用データは `expected_outputs/` にある。正常系・境界値・決定論的な異常系のケースを含む。Step 5のテストではそれぞれのモデル関数へ入力を渡し、数値を許容誤差、離散状態を完全一致で比較する。乱数を使うUIは同一エンジン内のリセット再生と、個別の一様サンプルを明示したfixtureで検証する。ブラウザ移植・UIテストはStep 5で行う。

収録図の元結果と比較の前提は [実験レポート](../reports/step2_experimental_basis.md)。近似探索、情報ボーナス、候補外規則の追加計算は教育用の比較であり、原論文の実験条件とは別に記録した。
