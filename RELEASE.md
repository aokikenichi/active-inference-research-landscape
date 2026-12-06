# v1.0.0の公開手順

公開先は `aokikenichi/active-inference-research-landscape`、サイトは [GitHub Pages](https://aokikenichi.github.io/active-inference-research-landscape/) を予定しています。ローカルはコミット未作成の `main`、リモート未設定です。GitHub APIで対象リポジトリは404、予定URLもHTTP 404でした。公開運用には対象のリポジトリを作成し、GitHub Pagesを設定できるアカウントが必要です。

1. GitHubで `aokikenichi/active-inference-research-landscape` を作成します。空のリポジトリを使う場合はREADMEの自動作成を外します。公開リポジトリではGitに追加するファイルを次のコマンドで確認します。

   ```sh
   git init -b main
   git status --short
   git add -- .github .gitignore README.md CHANGELOG.md LICENSE.md DEPENDENCIES.md SOURCES.md RELEASE.md \
     package.json package-lock.json site-config.json content data design figures labs schemas scripts src tests
   git diff --cached --name-only
   git commit -m "Release Active Inference Research Landscape v1.0.0"
   git remote add origin https://github.com/aokikenichi/active-inference-research-landscape.git
   ```

   ZIPから展開して始める環境で `git init` を使います。既に `main` がある今回のワークスペースでは `git init` を省略できます。`.gitignore` は監査ログ、添付ZIPの展開先、作業原資料、生成物を既定のGit追加から除外します。PagesのアーティファクトはCIで作る `dist/` です。

2. GitHubの **Settings → Pages → Build and deployment → Source** で **GitHub Actions** を選び、`git push -u origin main` を実行します。初回push後にPagesの設定を行った場合は **Actions → Build and deploy Research Landscape → Run workflow** で再実行します。
3. Actionsのビルド・ブラウザテストとデプロイが成功したら、公開URLのHome、P040、E002、LAB-03、P046からP033への転送、検索・JSON・CSV・フォントを開いて確認します。
4. 公開確認を終えたコミットに `git tag -a v1.0.0 -m 'Active Inference Research Landscape v1.0.0'` を作り、`git push origin v1.0.0` で送信します。GitHub Releaseに、必要に応じて配布ZIPとSHA-256を添付します。配布ZIPは監査資料も含むため、公開に向けた添付範囲はここで選びます。

既存巻への逆向きリンクを追加する場合は、各巻の編集元で `Active Inference Research Landscape · Belief, Information & Agency` と今回の公開URLをシリーズ欄へ追加し、各巻のプレビューと公開を個別に行います。今回の作業は既存2巻のリポジトリ変更を含みません。

[GitHub Pagesの公開元設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
