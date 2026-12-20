---
description: PR を要件と照らしてレビューし、許可を得てレビューコメントを投稿する（マージはしない）
argument-hint: "[PR番号]"
---

# PR レビュー

引数: `$ARGUMENTS`（PR 番号。省略可）

## 1. 対象の特定

- 引数があればその PR を使う。なければ `gh pr list --state open` で一覧を出し、1 件ならそれを、複数なら番号を聞く。
- `gh pr view <番号> --json title,body,author,headRefName,isDraft,mergeable,statusCheckRollup` で概要と CI の結果を取る。

## 2. レビュー

- `.claude/shared/review-criteria.md` の 5 観点に従って、`gh pr diff <番号>` とコードを読む。
- CI が成功しているなら、テストや lint は再実行しない。失敗しているなら、どのチェックが落ちたかだけを事実として書く。

## 3. 報告と投稿

- 観点ごとに結果をまとめ、指摘は「どこが、なぜ、どう直すか」を書く。指摘がない観点は一言添える。
- **投稿する前に、内容を見せて許可を取る。** 許可が出たら `gh pr review <番号> --comment --body-file <ファイル>` で投稿する。指摘がなければ、その旨をコメントする。
- **マージはしない。** マージは人が決める（main へのマージは本番デプロイになる）。
