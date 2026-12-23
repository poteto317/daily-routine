# ジャーナルの過去の記録カレンダー 実装プラン（#118）

設計: `docs/superpowers/specs/2026-12-23-journal-past-calendar-design.md`

## Task 1: 全件を持つ

1. `journalRecentEntries.test.ts` を `journalSortedEntries.test.ts` にし、31 件以上でも全件が返ることにして失敗を確認する
2. ファイルと関数を改名して `slice(0, 30)` を外し、`recentEntries` を `sortedEntries` にする（コンポーネントは `JournalPastEntries`、文言のキーは `pastEntries` にする）

## Task 2: 計算

`__tests__/journalCalendar.test.ts`（週の境目が月曜、今週以降は一覧側、月のマスの先頭の空き、年をまたぐ月の移動）を書いて失敗を確認し、`journalCalendar.ts` を実装する。

## Task 3: 画面

1. `JournalPastEntries.test.tsx` を直して失敗を確認する。既存のケースは `today` を渡して今週の日付と新しい空文言にする。受け入れ条件 1〜4 に加え、今月より先へ移れない、月を移ると選択が解除される、選んだ日の記録が無くなると一覧を出さない（`rerender` で確かめる）、記録のある日の印を足す。実際の保存を使う `JournalPage` のテストで、カレンダーから選んで削除する 1 ケースを足す
2. `JournalEntryList`、`JournalCalendar` を作り、`JournalPastEntries` で組み立てる。文言は `locales/ja.json` の `pastEntries` に足す。表示中の月と選んだ日は `JournalEarlierEntries` が持つ
3. `JournalPage` から `today` と全件を渡す。story を直し、`JournalCalendar` の story を足す

4. `JournalEditCard` は表示したときに `scrollIntoView` する（テストで呼び出しを確かめる）
5. `JournalPage.dateEdit.test.tsx` の、今週より前の記録を操作するケースは、カレンダーで日を選ぶ手順を足す

## Task 4: 文書

`features.md` を直し、設計の「文書」にあるテストマトリクスの 3 か所を直す。

## 仕上げ

`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、`npm run tailwind:scan`、変更ファイルの prettier。
