# 不具合報告を受付の列に起票する 設計

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/93?project=8

## 背景

アプリの「報告・問い合わせ」は、かんばんの Todo 列に直接起票される。`/feature-queue` は Todo を上から順に確認なしで実装するため、外部の利用者が書いた文章が、そのまま開発エージェントへの作業指示になりうる。

## 決めたこと

- 起票先の列は「受付」（利用者の決定）。人が内容を確認し、実装するものだけを Todo へ移す。
- 列名は定数で固定する。環境ごとの設定は増やさない（Todo を指定できる抜け道を作らない）。
- 「受付」列が無い場合は起票に失敗する。Todo などの別の列には起票しない。
- 題名は、整形の有無と利用者の入力に関係なく `[アプリからの報告] ` で始める。

## 変更

### 列の指定（`createScrumBoardItem.ts`）

- `name === "Todo"` の列を探す処理を、定数 `SCRUM_BOARD_INTAKE_COLUMN_NAME = "受付"`（`constants.ts`）の完全一致に変える。
- 列が無い、または id が正の整数でない場合は、「スクラムかんばんに有効な受付の列がありません」のエラーにする。既存の失敗の扱い（`bugReports` の `status: "error"`）になる。
- 起票結果の列が指定した列と一致することの確認は、今のまま使う。

### 題名（`buildIssueContent.ts`）

- 利用者の題名は、次の順で作る: 前後の空白を除く・連続する空白を 1 つにまとめる → `stripTitlePrefix` → 空なら説明の先頭から作る → 前置きを付ける → `@` の無害化 → かんばんの上限に切り詰める。
- `buildIssueTitle` が返す題名は、どの場合も上限内にする。前置きは先頭にあるので、切り詰めで失われない。
- 説明から作る題名と、Claude が整形した題名は、今と同じく前置きが付く。

## テスト

- 起票先の列が「受付」である。Todo 列だけがあるボードでは起票せず（POST しない）エラーになる。
- 利用者の題名に前置きが付く（題名をそのまま期待している既存のテストは書き換える）。前置きを入力済みでも二重にならない。前置きだけの題名は説明から作る。長い題名は上限に収まり、前置きが残る。

## 文書

起票先を Todo と書いている箇所（`firebase-functions/README.md`、`docs/02-development/bug-report-secrets-config.md`、`docs/02-development/architecture.md`、`docs/03-testing/test-matrix.md`、`docs/04-reference/features.md`）を「受付」に直す。`bug-report-secrets-config.md` の既定のオリジンがコードの既定値（`config.ts`）と違うので、合わせる。`bug-report-secrets-config.md` には、起票先を変える場合（検証用を含む）も先に「受付」列を作ることを書く。

`onBugReportCreated.ts` と `processBugReport.ts` の「Todo に作成する」というコメントも直す。

## 反映の順序

1. かんばんの daily-routine プロジェクトに「受付」列を作る。
2. `firebase deploy --only functions:onBugReportCreated` を実行する（利用者が行う）。
3. テストの報告を 1 件送り、「受付」列に入ることと `status: "issued"` を確かめる。

列を作る前に反映すると、その間の報告は起票に失敗する（報告は Firestore に残る）。反映するまでは、今までどおり Todo に起票される。

## 非対象・限界

- 反映前に Todo へ起票済みのカードは、手で確認する。
- 人が確認せずに Todo へ移せば、同じ危険が残る。
- dev-flow-kit の `/feature-queue` は変えない（Todo だけを対象にするため、受付の列は拾わない）。
- 本文の内容は変えない。
- 起票に失敗した報告（`status: "error"`）は自動で再処理しない。利用者の画面は送信成功のままになる。`bugReports` の `status == "error"` を確かめ、手で起票する場合も「受付」列に作る（添付画像のリンクは再発行しない）。
- 本文のゼロ幅文字や双方向の制御文字などの、画面で見えない文字は除かない。Todo へ移す前の確認では見えないことがある。
