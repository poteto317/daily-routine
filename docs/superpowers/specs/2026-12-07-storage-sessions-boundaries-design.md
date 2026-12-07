# 作業記録の保存処理（storageSessions）の境界のテスト 設計書

## 背景

作業記録（ワークセッション）は、日付ごとの配列（`WorkSessionHistory`、キー `work-sessions`）として保存される。`src/features/work-tracker/storageSessions.ts` がその読み書きを受け持つ。

- `getTodayWorkSessions`（5〜8 行目）: 今日の配列を返す。無ければ `[]`（7 行目の `|| []`）。
- `addWorkSession`（10〜16 行目）: 今日の配列が無ければ作り（13 行目の `|| []`）、末尾に足して、履歴全体を保存する。
- `updateWorkSession`（18〜29 行目）: 今日の配列だけを探す。今日の配列が無い（24 行目）か、ID が見つからない（26 行目）なら、保存せずに戻る。
- `deleteWorkSession`（31〜37 行目）: 今日の配列だけから消す。今日の配列が無ければ（34 行目）保存せずに戻る。前日以前の記録は消さない。
- `getSessionsByWorkName`（53〜57 行目）: 全期間の記録を新しい順に並べ（`getAllWorkSessions`）、作業名が完全に一致するものだけを返す。

`src/features/work-tracker/storageStats.ts` の `getWorkNameStats`（14〜19 行目）は、`getSessionsByWorkName` の結果の所要時間（無ければ `0`）を `calculateSessionStats` に渡す。

2026-12-06 のカバレッジの確認で、`getSessionsByWorkName`（53〜57 行目）と、7・13・24・26・34 行目の分岐の片側が、どのテストからも実行されていなかった（カード #46）。`storageStats.test.ts` は `storageSessions` をモックしているので、`getWorkNameStats` の絞り込みは本物では通っていない。日をまたいで画面を開いたまま前日の記録を消すと、知らせずに消えないまま終わる、という今の動きも仕様として固定されていない。テストを足して固定する。本番のコードは変えない。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。前日の記録を消せない動きは、今の仕様としてテストで固定する（直すかどうかは別のカードで決める）。
2. **足すテストは、`storage.sessions-and-stats.test.ts` の末尾に新しい `describe("work-tracker storage sessions/stats の境界と絞り込み")` としてまとめ、中を `describe("今日の履歴の読み書き")`（ケース 1〜5・8〜10。9・10 は PR レビューで足した）と `describe("作業名での絞り込みと集計")`（ケース 6・7）に分ける（SRP の確認で分けた）。** 既存の `describe` と同じく `beforeEach` で `setupDefaultStorageMocks()`（今日は `2026-02-12`、`@/lib/storage/core` は自動モック）を呼ぶ。履歴は各テストで `mockGetStorageItem.mockReturnValue(...)` で渡す。`mockReturnValue` は `mockImplementation` と同じく持続するが、次のテストの `setupDefaultStorageMocks` の `mockImplementation` で置き換わるので、次のテストへは漏れない。一方 `calculateSessionStats` は `setupDefaultStorageMocks` で置き直されず、`clearAllMocks` も実装を消さないので、前のテスト（既存の `{ count: 2, total: 300 }`）の戻り値が残る（L-169）。戻り値を確かめるテストは、その中で既存と違う戻り値を `mockReturnValue` で決める。
3. **保存したかどうかは `mockSetStorageItem` の呼び出しで確かめる。** 保存しない経路は `not.toHaveBeenCalled()`、保存する経路は最後の呼び出しの第 1 引数が `work-sessions`、第 2 引数が期待する履歴全体であることを `toEqual` で確かめる（日付のキーの過不足も見る）。
4. **偽物の `getStorageItem` は同じオブジェクトを返し、本番はそれを書き換えてから保存する。** そのため、呼ぶ前の値と比べる期待は、テストの中で新しく書いた値（リテラル）で持つ。渡したオブジェクトを期待に使い回さない（書き換えられた後の値と自分自身を比べて、常に通ってしまう）。
5. **`getWorkNameStats` は、このファイルで本物の `storageSessions` を通して確かめる。** このファイルは `storageSessions` をモックしていない。`calculateSessionStats` は自動モックなので、渡された所要時間の配列（`toHaveBeenCalledWith`）と、戻り値がそのまま返ることを確かめる。
6. **作業名の絞り込みは、前方一致や部分一致と見分けられる名前を混ぜる（L-616）。** 「設計」に対して「設計レビュー」「基本設計」を置き、完全に一致するものだけが返ることを確かめる。新しい順は、日付のキーを古い順（`2026-02-10` → `2026-02-12`）に入れ、`Object.values(...).flat()` の並びが期待（新しい順）の逆になるようにして、並べ替えを外すと順が変わるようにする（既存のテストはキーが新しい順なので、並べ替えを外しても通る）。
7. **`storageStats.ts` の 9 行目（`getTemplateStats` の `duration || 0`）は範囲外とする。** カードの範囲は `storageSessions.ts` と `getWorkNameStats`。

## 代替

- **`storageSessions.test.ts` を新しく作る。** 既存の `storage.sessions-and-stats.test.ts` がこの処理のテストの置き場で、カードも追加先に名指ししている。採らない。
- **前日の記録も消せるように直す。** 振る舞いを変えるので、テストを足すカードの範囲を超える。採らない。

## 確かめるケース

既定は、今日が `2026-02-12`。

1. 今日の配列が無い（`2026-02-11` だけがある）日に `addWorkSession` → 保存した履歴は `2026-02-11` がそのまま、`2026-02-12` に足した 1 件だけ。
2. 今日の配列に 1 件ある日に `addWorkSession` → 今日の配列は元の 1 件と足した 1 件の 2 件（この順）。
3. 今日の配列が無い日に `updateWorkSession`・`deleteWorkSession`（`2026-02-11` にある ID を渡す） → どちらも例外を投げず、`setStorageItem` は呼ばれない。`update` と `delete` は別のテスト（`it.each` の 2 行）にし、それぞれ自分の履歴を渡す。1 つのテストで続けて呼ぶと、偽物は同じオブジェクトを返すので、前の呼び出しが履歴を書き換えたかどうかで後の呼び出しの前提（今日の配列が無い）が変わる（本物は読むたびに新しいオブジェクトを返す。L-171）。
4. 今日の配列にない ID で `updateWorkSession` → `setStorageItem` は呼ばれない。履歴は前日と今日の両方を持たせ、どの日にも無い ID と前日の記録の ID の 2 通り（`it.each` の 2 行）で確かめる（前日の記録の ID で、今日の配列だけを探すことを固定する。ローカルレビューで足した）。
5. 今日の配列が別の記録を持つ日に、前日の記録の ID を `deleteWorkSession` → 保存した履歴で前日の記録が残り、今日の配列も変わらない（今の仕様の確認）。
6. `getSessionsByWorkName("設計")` → 作業名が「設計」のものだけが、`createdAt` の新しい順で返る。「設計レビュー」「基本設計」は含まない。
7. 本物の `storageSessions` を通した `getWorkNameStats("設計")` → `calculateSessionStats` に、作業名が一致する記録の所要時間が新しい順で渡る（所要時間の無い記録は `0`）。一致する記録の所要時間はそれぞれ違う値（1 件は無し）にし、順の逆転を見分けられるようにする。`calculateSessionStats` の戻り値はテストの中で既存と違う値に決め、それがそのまま返ることを確かめる。
8. 履歴に今日の配列が無いとき `getTodayWorkSessions` → `[]`。
9. 前日と今日の配列がある日に、今日の記録の既にある項目（`workName`）を `updateWorkSession` → 保存した履歴は、前日がそのまま、今日の記録は項目だけが新しい値（PR レビューで足した）。
10. 前日のキーを先に置いた前日と今日の配列があるとき `getTodayWorkSessions` → 今日の記録だけ（PR レビューで足した）。

## テスト

- 足した後、`npx jest src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts --coverage --collectCoverageFrom='src/features/work-tracker/{storageSessions,storageStats}.ts'` で、`storageSessions.ts` の未実行の文と 0 の分岐が無くなり、`storageStats.ts` の 15〜19 行目が実行されることを確かめる。
- 本番のコードに次の変異を 1 つずつ入れ、狙ったケースが落ちることを確かめる。行番号を指定して書き換え（`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N'`）、`diff` で狙いの行だけが変わったことを確かめてから実行し、書き戻した後は `cmp` で一致すること、テストが全部通ることを確かめる。変異を入れる前に元のコードでテストが通ること、失敗のメッセージで狙った `expect`（変異 4・6 は例外）で落ちたこと、ファイル全体の実行に加えて `-t` で狙いのケースだけを実行しても落ちることも確かめる（L-175・L-169）。
  1. 7 行目の `|| []` を消す → ケース 8
  2. 13 行目の `history[today] || []` を `[]` にする（今日の既存の記録を捨てる） → ケース 2
  3. 15 行目の `saveWorkSessionHistory(history)` を `saveWorkSessionHistory({ [today]: history[today] })` にする（他の日を捨てる） → ケース 1
  4. 24 行目の確認を消す → ケース 3（`update` が例外を投げる）
  5. 26 行目の確認を消す → ケース 4（`-1` の位置に書き込んで保存する）
  6. 34 行目の確認を消す → ケース 3（`delete` が例外を投げる）
  7. 55 行目の `session.workName === workName` を `session.workName.includes(workName)` にする → ケース 6・7
  8. 16 行目（`storageStats.ts`）の `session.duration || 0` を `session.duration || 1` にする → ケース 7
  9. 15 行目（`storageStats.ts`）の `getSessionsByWorkName(workName)` を `getSessionsByTemplateId(workName)` にする（作業名の絞り込みにつながっていない） → ケース 7
  10. 43 行目の `new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()` を `0` にする（並べ替えを外す） → ケース 6・7
  11. 35 行目を `for (const day of Object.keys(history)) history[day] = history[day].filter((session) => session.id !== sessionId);` にする（削除を全部の日に掛ける） → ケース 5
  12. 24 行目の後に、全部の日から ID を探して見つかった日の記録を書き換えて保存する処理を足す（更新を全部の日に掛ける） → ケース 4 の「前日の記録の ID」（ローカルレビューで足した）
  13. 28 行目の `saveWorkSessionHistory(history)` を `saveWorkSessionHistory({ [today]: history[today] })` にする（更新で他の日を捨てる） → ケース 9（PR レビューで足した）
  14. 27 行目のスプレッドの順を `{ ...updates, ...history[today][index] }` に逆にする（既にある項目を上書きしない） → ケース 9（PR レビューで足した）
  15. 7 行目を `history[getTodayString()] ? Object.values(history)[0] : []` にする（最初の日の配列を返す） → ケース 10（PR レビューで足した）
- `npm run verify` を通す。

## 影響範囲

テストだけを足す。本番の振る舞いは変わらない。保存先（`@/lib/storage/core`）は自動モックなので、本物の localStorage やクラウド同期は確かめない（L-059）。

## 関係する知見

- L-169: `clearAllMocks` は持続する実装を残す。各テストの前提は `beforeEach` と各テストの中で決める。
- L-171: 偽物の `getStorageItem` が同じオブジェクトを返すので、渡した値を期待に使い回さない（決めたこと 4）。
- L-175: 変異の前提（適用されたか、狙いの行だけが変わったか、落ちた理由が狙いどおりか）を確かめる。
- L-616: 完全一致を部分一致に変える変異や、並べ替えを外す変異が生き残らないよう、見分けられるデータを置く。
- L-059: 偽物の保存先では、本物の保存は確かめない。
