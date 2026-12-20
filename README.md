# shift-manage

シフトと収入（年収の壁）を管理する Web アプリ。TanStack Start を Cloudflare Workers + D1 で動かします。構成図は [docs/architecture.svg](docs/architecture.svg)。

## 必要なもの

- [Bun](https://bun.sh) 1.4 以降（npm は使わない）
- Node.js 22 以降（`cf` CLI の実行に必要）
- GitHub OAuth App（ログイン用）

パッケージは `bunfig.toml` の設定で [Takumi Guard](https://shisho.dev/docs/ja/t/guard/quickstart/npm/) のレジストリから取得します。

## ローカルで動かす

1. `bun install`
2. GitHub の Settings > Developer settings > OAuth Apps でアプリを作る。コールバック URL は `http://localhost:3000/api/auth/callback/github`
3. プロジェクト直下に `.dev.vars` を作り、次の 4 つを設定する（コミットしない）
   - `BETTER_AUTH_URL`（ローカルは `http://localhost:3000`）
   - `BETTER_AUTH_SECRET`（32 文字以上のランダムな値）
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
4. `bun run db:migrate:local`
5. `bun run dev`

## コマンド

| コマンド              | 内容                                                |
| --------------------- | --------------------------------------------------- |
| `bun run check`       | oxfmt、oxlint、型チェック                           |
| `bun run test`        | Vitest（`TZ=Asia/Tokyo` で実行）                    |
| `bun run build`       | 本番ビルド                                          |
| `bun run db:generate` | `src/db/schema.ts` の変更からマイグレーションを生成 |

## デプロイ

main に push すると `Deploy` ワークフローが自動で実行されます（Actions タブから手動でも実行できます）。D1 データベースは名前（`shift-manage`）で探し、なければ作ります。手作業が要るのは、トークンと GitHub の設定、OAuth App だけです。手順と、コードで再現できるものの一覧は [docs/deploy.md](docs/deploy.md) にあります。

現状、GitHub アカウントを持つ人は誰でもログインできます。

ログイン情報として保存するのは GitHub の ID とユーザー名だけです。メールアドレスは要求せず、IP アドレス、ブラウザ情報、アクセストークンもアプリのデータベースには保存しません。

運用のため、Cloudflare の Workers Logs と Issues（エラー検出）を有効にしています（`cloudflare.config.ts` の `observability`）。リクエストのログには IP アドレスなどが含まれ、7 日間 Cloudflare 側に残ります。ログは `cf observability tail --worker shift-manage` で流せます。

## 依存の更新

- GitHub Actions はコミット SHA と `.github/workflows/actions.lock` で固定。変更したら `gh actions-lock` を実行する
- Dependabot: Actions の major 以外は自動マージ、アプリの依存は PR を人がレビューする
- 自動マージには、リポジトリ設定の「Allow auto-merge」と main の必須チェックが必要
