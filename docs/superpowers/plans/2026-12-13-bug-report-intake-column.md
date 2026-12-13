# 不具合報告を受付の列に起票する 実装プラン

設計書: docs/superpowers/specs/2026-12-13-bug-report-intake-column-design.md（振る舞いの正はこの設計書）

各 Task はテストを先に書き、失敗を確認してから実装する。テストは直下の `npm test -- firebase-functions/src/bugReport` で走る。`firebase-functions/` の `npm run build` はテストも含めた型検査。

## Task 1: 起票先の列

- [ ] `firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`: ボードの列の代用を「受付」にし、次を足す。Todo と受付の両方がある場合は受付の id で POST する / Todo 列だけの場合は「受付の列」のエラーになり、POST の `fetch` を呼ばない。エラーの期待値を「受付の列」の文言にし、テスト名と `it.each` の列名もすべて「受付」に直す（id 不正のケースに "Todo" を残すと、id の検査を通らずに成功してしまう）。
- [ ] `constants.ts` に `export const SCRUM_BOARD_INTAKE_COLUMN_NAME = "受付";` を足す（コメント: 外部の文章を自動実装の対象の列に入れないため、Todo とは別にする）。
- [ ] `createScrumBoardItem.ts`: `column?.name === "Todo"` を定数との比較にし、変数名を `intakeColumn` にする。エラー文言は「スクラムかんばんに有効な受付の列がありません」。
- [ ] ほかのテスト（`onBugReportCreated`、`handleBugReport` など）がボードの列に Todo を使っていれば直す。

## Task 2: 題名の前置き

- [ ] `__tests__/buildIssueContent.test.ts`: 利用者の題名の期待値を `[アプリからの報告] …` に直し、次を足す。前置きを入力済みでも 1 つだけ / 前後と連続の空白を整える / 前置きだけの題名は説明から作る / 説明が前置きで始まっても二重にならない / `SCRUM_BOARD_TITLE_MAX_LENGTH` を超える題名は上限ちょうどに収まり前置きで始まる（`@` を含む場合も）。題名をそのまま期待しているほかのテストも直す。
- [ ] `buildIssueContent.ts` の `buildIssueTitle` を次の形にする（`stripTitlePrefix` は後ろで `export const` されているので、呼び出し時には初期化済み。`buildDraftIssueTitle` と共通の「前置き → 無害化 → 切り詰め」は 1 つの関数にする）。

```ts
const collapseSpaces = (text: string): string =>
  text.replace(/\s+/g, " ").trim();

/** 外部由来の印を必ず付け、@ を無害化してから上限に切り詰める */
const toPrefixedTitle = (text: string): string =>
  truncateCodePoints(
    sanitizeMention(text ? `${TITLE_PREFIX} ${text}` : TITLE_PREFIX),
    SCRUM_BOARD_TITLE_MAX_LENGTH,
  );

export const buildIssueTitle = (report: BugReportContentSource): string =>
  toPrefixedTitle(
    stripTitlePrefix(collapseSpaces(report.title ?? "")) ||
      truncateCodePoints(
        stripTitlePrefix(collapseSpaces(report.description)),
        TITLE_SNIPPET_LENGTH,
      ),
  );
```

`buildDraftIssueTitle` は `toPrefixedTitle(stripTitlePrefix(collapseSpaces(draft.title)))` にする。整形後の題名が空の場合の今の出力（前置き + 空白）が、テストで固定されていないか確かめる。

## Task 3: 文書とコメント

- [ ] 設計書の「文書」のとおり直す（`features.md` と `architecture.md` には `prettier --write` を掛けない）。
- [ ] 検証: 直下で `npm test && npm run lint && npm run typecheck && npm run build`、`firebase-functions/` で `npm run build`。反映の順序（列の作成 → `firebase deploy --only functions:onBugReportCreated`）を PR 本文に書く（デプロイはしない）。
