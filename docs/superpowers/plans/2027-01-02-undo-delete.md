# 削除を元に戻せるようにする 実装プラン

設計書: `docs/superpowers/specs/2027-01-02-undo-delete-design.md`。各タスクは、失敗するテスト → 実装 → 対象のテストの順に進める。最後に `npm run verify` を通す。

共通の約束:

- 確認に使っていた `confirm*` の引数・関数・文言と、そのテストは消す（残す確認は設計書の「対象外」）。
- 各画面のテストは、`window.confirm` が呼ばれないこと、消えること、`undoLatest()`（テスト用の補助。提案の `undo` を呼ぶ）で保存データと表示が戻ることを確かめる。
- 知見: L-001、L-002、L-453、L-458、L-460、L-883。

## Task 1: `src/lib/undo/revertChange.ts`

- [ ] `revertChange(before: unknown, after: unknown, current: unknown): unknown` と、内容の比較 `isSameJson(a, b): boolean`（キーの順は無視）
- [ ] テスト: 設計書の規則ごと。複数の要素の順、同じ日の残りを移した場合、その日が作り直された場合、体重の入れ直し、旧形式の日誌、印の除去、変更なしは同じ参照

## Task 2: `src/lib/undo/undoOffer.ts` と `deleteWithUndo.ts`

- [ ] `type UndoResult = "restored" | "superseded" | "failed" | "expired"`、`type UndoOffer = { message: string; undo: () => UndoResult }`
- [ ] `offerUndo(offer)`、`clearUndoOffer(offer?)`（渡したときは、それが今の提案のときだけ消す）、`getUndoOffer()`、`subscribeUndoOffer(listener)`
- [ ] `deleteWithUndo<T>({ key, message, remove, onRestored: (restored: T) => void }): void`
  - 保存データは、利用者ごとのキーを直接読み、未保存（`null`）と読み取り失敗（`undefined`）を分ける。削除の前が未保存なら、削除の後の形に合わせた空の配列かオブジェクトとみなす（初期の運動種目は、未保存でも削除できる）。前後が同じ、または読めないなら提案を出さず、前の提案はそのまま残す
  - `undo`: 利用者が違えば `expired`。読めなければ `failed`。`current` が `before` と同じなら書かずに `restored`。`revertChange` の結果が `current` と同じなら `superseded`。`setStorageItem` が `false` なら `failed`

## Task 3: 表示

- [ ] `UndoToast` の中で提案を購読する（`useSyncExternalStore`）。画面ごとのフックは作らず、削除の処理から `deleteWithUndo` を直接呼ぶ
- [ ] `PageLayout` で、`currentPage` が変わったときに提案を取り下げる（ルーティンのフックは、別の画面へ移っても消えない `HomePage` にある）
- [ ] `src/components/UndoToast.tsx` を `ClientProviders` に置く。10 秒、ポインターとフォーカスで停止。`superseded` は文を差し替えて 10 秒後に消す。文言は `src/components/locales/ja.json`
- [ ] Storybook のストーリー

## Task 4: 記録の画面

食事、体重、作業記録、日誌、業務日誌、運動の記録と種目、プリセット、家計簿の支出。

- [ ] 各 `*AndReload` などから確認を外し、`deleteWithUndo` を使う。`onRestored` は既にある再読込
- [ ] 家計簿は、削除の後に月を移しても、今見ている月を読み直す（今の月を ref で持つ）
- [ ] 運動の種目は、一度も保存していない状態で初期種目を消して戻すテストを書く
- [ ] 運動は、削除の失敗（例外）を今までどおり表示し、提案を出さない

## Task 5: 一覧の画面

家計簿のカテゴリ・支出項目・収入項目、Todo のカテゴリ・リスト・アイテム。

- [ ] `categoryPersistence.ts` の `deleteCategoryAndPersist` から確認を外す
- [ ] `usePersistedList` の画面は `reloadItems`、リスト管理は `setLists`、Todo の詳細は `persist(restored)`
- [ ] テスト: `TodoListsPage` でリストを切り替えると提案が消える（`key` で作り直される）

## Task 6: ルーティン

- [ ] `deleteRoutineWithConfirmation` を `routineDeleteWithUndo.ts` の `deleteRoutineWithUndo` に替え、`deleteConfirm.ts` を消す
- [ ] `routinePersistenceSync.ts` に `publishRoutines(routines)`（イベントと通知用の同期）
- [ ] 別の画面へ移ると提案が消えるテスト
- [ ] 今日の完了を戻す処理。日付が同じなら `saveDailyProgress` で履歴も作り直す
- [ ] `onRestored` は 完了を戻す → `publishRoutines` の順に呼ぶ（イベントで画面が進捗を読み直すため、逆だと完了が表示に戻らない）
- [ ] テスト: 完了済みの A を消し、B を切り替え、元に戻すと A の完了と履歴が、保存データと画面の両方で戻る

## Task 7: 買い物

- [ ] `remove` と `removeOffer` の画面を消し、`ShoppingActions` に直接の削除を足す。`ShoppingWorkspace` で `deleteWithUndo` を使い、`onRestored` で変更のイベントを送る
- [ ] 詳細で品目を消して一覧に戻っても、提案が残るテスト
- [ ] `e2e/shopping-list.spec.ts` の確認画面の操作を消し、「元に戻す」で品目が戻ることを足す
- [ ] 競合や書き込みの失敗は今までどおり表示し、提案を出さない

## Task 8: 文書

- [ ] `docs/04-reference/features.md`、`docs/03-testing/test-matrix.md`、`docs/03-testing/test-coverage-map.md`、`src/features/test-matrix/`（`initialData.ts`、`detailed-test-cases/`）の削除の記述を直す
- [ ] `node tools/generate-android-matrix.js` で `matrix.json` を作り直す（#187 で漏れた）

## Task 9: 検証

- [ ] `npm run verify`
- [ ] 変更した E2E（`npx playwright test e2e/shopping-list.spec.ts`）
