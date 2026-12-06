# 依存関係

| 用途 | バージョン | ライセンス・配布 |
|---|---|---|
| Node.js | 24.22.3で検証、プロジェクト要件22以上 | Node.jsディストリビューション、サイトに含めない |
| Python | 3.12系でビルド可、3.9.12で参照実験を再計算 | PSF、サイトに含めない |
| KaTeX | 0.19.1 | MIT。公式npm配布物とSHA-512を照合。ビルドにESM、公開にCSS・フォント・ライセンスを同梱 |
| Marked | 17.0.5 | MIT、同梱ESMをビルドで使用 |
| Playwright / playwright-core | 1.62.1 | Apache-2.0、開発依存 |
| axe-core | 4.11.1 | MPL-2.0、開発依存 |
| fsevents | 2.3.2 | MIT、PlaywrightのmacOS用オプション依存 |

JavaScriptの取得版とintegrityは [package-lock.json](package-lock.json) に記載。閲覧時のJavaScriptはフレームワーク、CDN、外部APIを要求しません。Python参照の固定版は [requirements.txt](labs/reference_python/experiments/requirements.txt) を参照してください。再計算時に使用した代替環境と比較方法は検証記録にあります。

- [KaTeXのオプション](https://katex.org/docs/options)
- [Marked公式リポジトリ](https://github.com/markedjs/marked)
- [GitHub Pages用のStarter Workflow](https://github.com/actions/starter-workflows/blob/main/pages/static.yml)
