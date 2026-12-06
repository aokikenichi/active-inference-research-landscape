# 実験の再実行

ZIPを展開して `labs/reference_python` に移動する。環境は [environment.json](environment.json) と [requirements.txt](requirements.txt) を参照。

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install -r experiments/requirements.txt
python experiments/run_all.py
python -m unittest discover -s tests -v
python validation/primary_source_checks.py
python ../../validation/validate_data.py
```

個別の実験は `python experiments/run_all.py --only 2` のように番号を渡す。各フォルダの `config.json` がパラメータ、`run.py` がアルゴリズム、`results.json` と `summary.csv` が保存結果。図は `figures/`。数理・解釈・比較の制約は [実験レポート](../../../reports/step2_experimental_basis.md)。タイムスタンプと実行環境に依存する時間の測定は再実行で変わり得る。CSVの区間はJSON配列を文字列にした表記。

データ解析・数理は独立なNumPy/SciPy実装。pymdp v1.0.4は公式APIのみ確認。別のパッケージに依存せず実験を再実行できる。
