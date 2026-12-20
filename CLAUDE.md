# shift-manage

シフトと収入（年収の壁）を管理する Web アプリ。TanStack Start を Cloudflare Workers + D1（Drizzle）で動かし、ログインは better-auth の GitHub OAuth。セットアップとデプロイは `README.md`、構成図は `docs/architecture.svg`。

## 境界

- DB へのアクセスは `src/lib/repository.ts` に集める。ユーザーごとの所有権チェックもここ。リクエストや認証は持ち込まない（実 SQLite でテストするため）
- サーバー関数は `src/lib/server-data.ts`。認証して `repository` を呼ぶだけにする
- 給与・収入・おすすめの計算は `src/lib/domain.ts`（元の app.js の移植）。入力の検証は `src/lib/schemas.ts`（valibot）
- スキーマを変えたら `bun run db:generate` でマイグレーションを作る。生成された `drizzle/` は手で編集しない
- 保存するログイン情報は GitHub の ID とユーザー名だけ。メール・トークン・IP・ブラウザ情報は保存しない

## 仕組みで守っているもの（ここには書かない）

- 整形・lint・型・テストは lefthook の pre-commit と CI。機密ファイル（`.env*`、`.dev.vars`）は PreToolUse フックが止める
- 認証・DB スキーマ・インフラ設定の変更は `CODEOWNERS` で人の承認が必要

## 決めたことの記録

設計の既定から外れた判断や、実装中に決めた小さなことは `docs/decisions/` に 1 決定 1 ファイルで書く（形式は `docs/decisions/README.md`）。

## 書き方

- パッケージ管理は `bun` のみ（npm は使わない）
- コミットメッセージと PR は英語、文書は日本語
