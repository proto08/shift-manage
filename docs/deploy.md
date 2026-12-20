# デプロイ

main に push すると、`.github/workflows/deploy.yml` が本番にデプロイします（Actions タブから手動でも実行できます）。**main へのマージは、そのまま本番への反映です。**

## 何がコードで、何が手作業か

| 項目 | 場所 | 状態 |
| --- | --- | --- |
| Worker の名前・互換設定・バインディング | `cloudflare.config.ts` | コード |
| D1 データベースの作成 | `scripts/resolve-d1.ts`（デプロイのたびに、名前で探し、なければ作る） | コード |
| D1 のスキーマ（マイグレーション） | `drizzle/` と、デプロイ前の `cf d1 migrations apply` | コード |
| Worker の Secrets の値 | GitHub Secrets から、デプロイ時に `--secrets-file` でアップロード | コード（4 つとも GitHub Secrets にあるとき） |
| Cloudflare の API トークンとアカウント ID | GitHub Secrets | **手作業** |
| GitHub の `production` environment（承認者） | リポジトリの設定 | **手作業** |
| GitHub OAuth App | GitHub の設定 | **手作業** |

`cf` の設定ファイルには、D1 のマイグレーションの適用と Secrets の値を書く場所がありません。そのため、この 2 つは `cloudflare.config.ts` の外（ワークフロー）にあります。

## 初回の準備（手作業）

1. **Cloudflare の API トークンを作る。** Worker と D1 を編集できる権限が要ります。アカウント ID も控えます。
2. **GitHub の `production` environment を作る**（Settings > Environments）。承認者を付けると、デプロイの前に承認待ちになります。
3. **environment の Secrets に入れる。**
   - 必須: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
   - 任意（**4 つすべてか、1 つもなしか**）: `BETTER_AUTH_URL`（公開 URL と一致させる）, `BETTER_AUTH_SECRET`（32 文字以上のランダムな値）, `GH_OAUTH_CLIENT_ID`, `GH_OAUTH_CLIENT_SECRET`
   - 1 つもなければ、Worker にすでに登録された Secrets をそのまま使います。一部だけだと、空の値で上書きしないようにデプロイが失敗します。
   - GitHub は `GITHUB_` で始まる Secrets 名を許さないので、OAuth の 2 つだけ `GH_OAUTH_*` という名前です（Worker 側では `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`）。
4. **本番用の GitHub OAuth App を作る。** コールバック URL は `<公開URL>/api/auth/callback/github`。

D1 データベースの ID を控えて設定する必要はありません。

## 通常のデプロイ

ワークフローは次の順に進み、どれかが失敗したら、そこで止まります。

1. `bun run check`、`bun run test`
2. D1 データベースを名前で探す（なければ作る）
3. 本番 D1 にマイグレーションを適用する
4. Worker をデプロイする（Secrets は上の条件でアップロード）

マイグレーションはデプロイの**前**に、旧い Worker が動いたまま適用されます。列の削除や名前の変更のような破壊的な変更は、「新しい列を足す、コードを切り替える、古い列を消す」の 3 段階に分けてください。

## 確認する

```sh
gh run list --workflow=deploy.yml --limit 5      # 実行履歴
bunx cf workers deployments list --worker shift-manage   # いま配信されているデプロイ
```

## 戻す

直前の変更を取り消す PR（`git revert`）を出して main にマージします。マージで再デプロイされます。

## 注意

- D1 は名前 `shift-manage` で探します。`cloudflare.config.ts` とワークフローの名前を変えると、**空の新しい DB が作られます**。名前を変えるときは、データの移行を先に考えてください。
- 手元の `bun run dev` は、`cloudflare.config.ts` の `D1_DATABASE_ID` の既定値（ローカル用の ID）を使います。`.dev.vars` に Secrets を置きます（コミットしない）。
