# Active Inference Research Landscape

**Research Landscape Vol. 03 · v1.0.0**

脳とAIは、世界をどのように理解し、行動を決定するのか。研究領域・文献・式・Evidence・Claim・計算実験を相互にたどる日本語の研究ポータルです。調査基準日は2026年12月5日です。Step 5の原典再確認は各レコードとリリース記録に記載しています。

- リポジトリ名 `active-inference-research-landscape`
- 想定公開先 [GitHub Pages](https://aokikenichi.github.io/active-inference-research-landscape/)
- Step 5検証記録と監査の残件は配布ZIP内の `reports/step5/` を参照。 · [出典と利用条件](SOURCES.md) · [公開手順](RELEASE.md)

## ローカルで閲覧

Node.js 22以降とPython 3.9以降を使います。配布ZIPの `dist/` はビルド済みです。

```sh
npm run preview
```

[http://127.0.0.1:4173/active-inference-research-landscape/](http://127.0.0.1:4173/active-inference-research-landscape/) を開きます。Node.jsだけの環境では `node scripts/preview.mjs` を実行できます。

## ビルドと検証

```sh
npm run build
npm test
npm ci
npx playwright install chromium
npm run test:browser
```

`npm run build` と `npm test` は外部ライブラリのインストールなしで実行できます。ビルドがKaTeXとMarkedの同梱版を使い、`npm ci` がブラウザテストの固定版を取得します。既にインストール済みのChromeを使う場合は `CHROME_PATH` に実行ファイルを指定できます。Python参照実験は [LabのREADME](labs/README.md) を参照してください。

配布ZIPから正規JSONと照合する場合は、Python 3.12の仮想環境で `labs/reference_python/experiments/requirements.txt` をインストールし、`python validation/validate_data.py` と `python validation/validate_references.py` を実行します。

## 更新

1. `data/*.json` の正規レコードを更新します。識別子は維持し、研究の確認日、確認範囲、参照を更新します。
2. 原稿は `content/`、ルートは `design/sitemap.json`、図は `figures/` を更新します。公開するデータとフィールドは `scripts/site-data.mjs` の投影に明示します。Labの操作契約は `data/labs.json`、参照数値は `labs/expected_outputs/` にあります。
3. データ変更時は `python validation/validate_data.py --write-csv` で編集用CSVを更新します。意図した数理モデルの変更がある場合はPythonを先に再計算し、変更理由と照合結果を記録します。
4. `npm run build`、`npm test`、`npm run test:browser` を実行します。公開先が変わる場合は末尾がスラッシュの `SITE_URL` とワークフローの値を更新します。検証した版を [公開手順](RELEASE.md) に沿ってリリースします。

## 構成

`content/` はMarkdown原稿、`data/` は正規JSON、`design/` と `figures/` は設計と図解です。`scripts/` がHTML・公開データ・検索索引を生成します。`src/scripts/labs/` は数値コア・Worker・DOM表示、`labs/reference_python/` はPython参照実装です。Pagesの公開対象は `dist/` です。
