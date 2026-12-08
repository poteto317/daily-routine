# 設定・同期画面の失敗時の扱い（アップロード失敗、同期履歴の適用・削除の失敗）のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** クラウドへのアップロードの失敗、同期履歴の適用の失敗・削除の失敗で、失敗の alert を出し、成功の alert・再読み込み・一覧の更新をせず、表示を戻して `false` を返すことを、フックのテストで固定する。成功で `true` を返すこと、成功で失敗の alert を出さないこと、upload の成功で `console.error` を呼ばないこと（PR レビュー第 1 周で追加）も、既存の成功のテストで固定する。

**Architecture:** 本番のコードは変えない。テストは `src/features/settings/__tests__/useCloudSyncActions.test.tsx` と `src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx` の、同じ関数の既存のテストの直後に足す。reject は `mockRejectedValueOnce` でテストの中で使い切る。足すテストは今の振る舞いを固定するもので、足した時点で通るのが正しい。検知力は、各テストが狙いの変異で落ちることで確かめる（Task 3）。

**Tech Stack:** TypeScript、React、Jest 30（jsdom）、Testing Library（`renderHook`・`act`）

設計書: `docs/superpowers/specs/2026-12-08-sync-settings-failure-handling-design.md`

## ファイル

- 変更: `src/features/settings/__tests__/useCloudSyncActions.test.tsx`（既存の upload の成功のテストに、失敗の alert を出さない確認と `console.error` を呼ばない確認（後者は PR レビュー第 1 周で追加）を足して名前を直し、`it` 1 件を足す。3 件 → 4 件）
- 変更: `src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`（既存の成功のテスト 2 件に、失敗の alert を出さない確認と戻り値の確認を足して名前を直し、`it` 2 件を足す。3 件 → 5 件）

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl49`

気をつける知見: L-001・L-002・L-059・L-065（優先度 A）、L-168・L-169・L-175・L-616・L-203（設計書の「関係する知見」）。

このプランのコードは、2026-12-08 に 2 つのテストファイルへ一時的に入れて、9 件すべてが通り、prettier・eslint・`tsc -p tsconfig.test.json` で問題が無いことを確かめた。確かめた後は元に戻し、控えと `cmp` で一致し、`git diff --stat` が空であることを確かめた。3 件の成功のテストに失敗の alert を出さない確認を足す変更（Task 1 Step 1、Task 2 Step 1・3。変異 18〜20）は、プランのレビュー第 2 周の後に足したもので、この確認の後に入った。変異 18〜20 は、既存のテスト（3 件・3 件）で生き残ることを実測した（プランのレビュー第 2 周では、この確認を足す前のプランのコードでも全件通ることを実測した）。足した後に通ることと落ちる expect は、実装で確かめる。`console.error` を呼ばない確認（Task 1 Step 1。変異 21）は PR レビュー第 1 周で足したもので、これもこの確認の後に入った（「実装の後に変わった点」を参照）。

---

### Task 1: アップロードの成功で失敗の alert を出さず error も記録しない確認と、失敗のテストを足す

**Files:**

- Modify: `src/features/settings/__tests__/useCloudSyncActions.test.tsx`

- [x] **Step 1: 「upload 成功時に upload を実行して成功 alert を出す」に失敗の alert を出さない確認と `console.error` を呼ばない確認を足し、名前を直す**

最後に `uploadError` の alert が出ないことと、`console.error` が呼ばれないことを確かめる。名前に「失敗の alert を出さず、error も記録しない」を足す（設計書の決めたこと 9・11・12。`console.error` の確認は PR レビュー第 1 周で足した）。テスト全体は次のとおり。

```tsx
it("upload 成功時に upload を実行して成功 alert を出し、失敗の alert を出さず、error も記録しない", async () => {
  const resultShape = {
    handleUploadToCloud: jest.fn(),
    handleDownloadFromCloud: jest.fn(),
    composed: true,
  };
  (createCloudSyncActionsResult as jest.Mock).mockReturnValue(resultShape);

  const { result } = renderHook(() => useCloudSyncActions());

  expect(result.current).toBe(resultShape);
  expect(createCloudSyncActionsResult).toHaveBeenCalledWith({
    handleUploadToCloud: expect.any(Function),
    handleDownloadFromCloud: expect.any(Function),
  });

  const builtHandleUploadToCloud = (createCloudSyncActionsResult as jest.Mock)
    .mock.calls[0][0].handleUploadToCloud as () => Promise<void>;

  await act(async () => {
    await builtHandleUploadToCloud();
  });

  expect(window.confirm).toHaveBeenCalledWith(
    CLOUD_SYNC_MESSAGES.confirmUpload,
  );
  expect(uploadToFirestore).toHaveBeenCalled();
  expect(window.alert).toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadSuccess);
  expect(window.alert).not.toHaveBeenCalledWith(
    CLOUD_SYNC_MESSAGES.uploadError,
  );
  expect(console.error).not.toHaveBeenCalled();
});
```

- [x] **Step 2: その直後に、upload の失敗のテストを 1 件足す**

「confirm が false なら upload/download を中断する」の前に置く（設計書の決めたこと 8）。reject は `mockRejectedValueOnce` で、このテストの中で使い切る（決めたこと 4。`beforeEach` の `jest.clearAllMocks()` は `Once` のキューを消さない、L-169）。expect の順は、変異を見分けるために変えない（決めたこと 6）。

```tsx
it("upload 失敗時に error を記録して失敗の alert を出し、成功の alert は出さない", async () => {
  const error = new Error("upload failed");
  (uploadToFirestore as jest.Mock).mockRejectedValueOnce(error);
  (createCloudSyncActionsResult as jest.Mock).mockReturnValue({
    handleUploadToCloud: jest.fn(),
    handleDownloadFromCloud: jest.fn(),
  });
  renderHook(() => useCloudSyncActions());

  const builtHandleUploadToCloud = (createCloudSyncActionsResult as jest.Mock)
    .mock.calls[0][0].handleUploadToCloud as () => Promise<void>;

  await act(async () => {
    await builtHandleUploadToCloud();
  });

  expect(uploadToFirestore).toHaveBeenCalledTimes(1);
  expect(window.alert).toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError);
  expect(window.alert).not.toHaveBeenCalledWith(
    CLOUD_SYNC_MESSAGES.uploadSuccess,
  );
  expect(console.error).toHaveBeenCalledWith(error);
});
```

- [x] **Step 3: 実行する**

Run: `npx jest src/features/settings/__tests__/useCloudSyncActions.test.tsx`
Expected: 4 件 PASS（既存 3 件のうち 1 件は名前を直した。足した 1 件）。整形は Task 2 Step 5 でまとめて行う（Step 1 の文言の `toHaveBeenCalledWith(` の引数は、ファイルの中では次の行へ折り返される）。

### Task 2: 同期履歴の適用・削除の成功で失敗の alert を出さず true を返す確認と、失敗のテストを足す

**Files:**

- Modify: `src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`

- [x] **Step 1: 「履歴適用成功時に通知とリロードを実行する」に失敗の alert を出さない確認と戻り値の確認を足し、名前を直す**

`applySuccess` の alert の確認の直後に `applyFailed` の alert が出ないことを確かめ、戻り値を受け取って最後に `true` を確かめる。名前に「失敗の alert は出さず、true を返す」を足す（設計書の決めたこと 2・9・11）。テスト全体は次のとおり。

```tsx
it("履歴適用成功時に通知とリロードを実行し、失敗の alert は出さず、true を返す", async () => {
  const setActiveSnapshotId = jest.fn();
  const setSnapshots = jest.fn();
  const { result } = renderHook(() =>
    useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
  );

  let applied: boolean | undefined;
  await act(async () => {
    applied = await result.current.handleApply("snapshot-1");
  });

  expect(setActiveSnapshotId).toHaveBeenNthCalledWith(1, "snapshot-1");
  expect(applySyncSnapshot).toHaveBeenCalledWith("snapshot-1");
  expect(window.alert).toHaveBeenCalledWith(texts.snapshotManager.applySuccess);
  expect(window.alert).not.toHaveBeenCalledWith(
    texts.snapshotManager.applyFailed,
  );
  expect(reloadAfterDownload).toHaveBeenCalled();
  expect(setActiveSnapshotId).toHaveBeenLastCalledWith(null);
  expect(applied).toBe(true);
});
```

- [x] **Step 2: その直後に、適用の失敗のテストを足す**

```tsx
it("履歴適用失敗時に失敗の alert を出し、成功の alert もリロードもせず、適用中の表示を戻して false を返す", async () => {
  (applySyncSnapshot as jest.Mock).mockRejectedValueOnce(
    new Error("apply failed"),
  );
  const setActiveSnapshotId = jest.fn();
  const setSnapshots = jest.fn();
  const { result } = renderHook(() =>
    useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
  );

  let applied: boolean | undefined;
  await act(async () => {
    applied = await result.current.handleApply("snapshot-1");
  });

  expect(applySyncSnapshot).toHaveBeenCalledWith("snapshot-1");
  expect(window.alert).toHaveBeenCalledWith(texts.snapshotManager.applyFailed);
  expect(window.alert).not.toHaveBeenCalledWith(
    texts.snapshotManager.applySuccess,
  );
  expect(reloadAfterDownload).not.toHaveBeenCalled();
  expect(setActiveSnapshotId.mock.calls).toEqual([["snapshot-1"], [null]]);
  expect(applied).toBe(false);
});
```

（このプランのコードは `describe` の外の深さで書いている。ファイルの中ではインデントが 2 つ深くなり、prettier は Step 1・2・4 の alert の文言の `toHaveBeenCalledWith(` の引数を次の行へ折り返す。足した後に Step 5 で `npx prettier --write` をかける。）

- [x] **Step 3: 「履歴削除成功時に一覧から除外する」に失敗の alert を出さない確認と戻り値の確認を足し、名前を直す**

`setSnapshots` の確認の直後に `deleteFailed` の alert が出ないことを確かめ、最後に戻り値の `true` を確かめる（設計書の決めたこと 2・9・11）。

```tsx
it("履歴削除成功時に一覧から除外し、失敗の alert は出さず、true を返す", async () => {
  const setActiveSnapshotId = jest.fn();
  const setSnapshots = jest.fn();
  const { result } = renderHook(() =>
    useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
  );

  let deleted: boolean | undefined;
  await act(async () => {
    deleted = await result.current.handleDelete("snapshot-1");
  });

  expect(deleteSyncSnapshot).toHaveBeenCalledWith("snapshot-1");
  expect(setSnapshots).toHaveBeenCalledWith(expect.any(Function));
  expect(window.alert).not.toHaveBeenCalledWith(
    texts.snapshotManager.deleteFailed,
  );
  expect(setActiveSnapshotId).toHaveBeenNthCalledWith(1, "snapshot-1");
  expect(setActiveSnapshotId).toHaveBeenLastCalledWith(null);
  expect(deleted).toBe(true);
});
```

- [x] **Step 4: その直後（「履歴削除をキャンセルした場合は削除しない」の前）に、削除の失敗のテストを足す**

```tsx
it("履歴削除失敗時に失敗の alert を出し、一覧を変えず、削除中の表示を戻して false を返す", async () => {
  (deleteSyncSnapshot as jest.Mock).mockRejectedValueOnce(
    new Error("delete failed"),
  );
  const setActiveSnapshotId = jest.fn();
  const setSnapshots = jest.fn();
  const { result } = renderHook(() =>
    useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
  );

  let deleted: boolean | undefined;
  await act(async () => {
    deleted = await result.current.handleDelete("snapshot-1");
  });

  expect(deleteSyncSnapshot).toHaveBeenCalledWith("snapshot-1");
  expect(window.alert).toHaveBeenCalledWith(texts.snapshotManager.deleteFailed);
  expect(setSnapshots).not.toHaveBeenCalled();
  expect(setActiveSnapshotId.mock.calls).toEqual([["snapshot-1"], [null]]);
  expect(deleted).toBe(false);
});
```

- [x] **Step 5: 整形して実行する**

Run: `npx prettier --write src/features/settings/__tests__/useCloudSyncActions.test.tsx src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`

Run: `npx jest src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`
Expected: 5 件 PASS（既存 3 件のうち 2 件は名前を直した。足した 2 件）。`useCloudSyncActions.test.tsx` も整形の後にもう一度実行し、4 件 PASS を確かめる。

Run: `npx eslint --max-warnings 0 src/features/settings/__tests__/useCloudSyncActions.test.tsx src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx && npx tsc --noEmit -p tsconfig.test.json`
Expected: エラーなし。

### Task 3: カバレッジと変異と検証

- [x] **Step 1: カバレッジ**

Run: `npx jest src/features/settings/__tests__/useCloudSyncActions.test.tsx src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx --coverage --collectCoverageFrom=src/features/settings/state/useCloudSyncActions.ts --collectCoverageFrom=src/features/sync/useSyncSnapshotActionHandlers.ts`
Expected: 2 スイート・9 件 PASS。2 ファイルとも文・関数・行が 100%（変更前は `useCloudSyncActions.ts` の 15〜17 行目、`useSyncSnapshotActionHandlers.ts` の 32〜34・56〜58 行目が未実行だった）。分岐は `useCloudSyncActions.ts` が 88.88%（27 行目、download の成功の続き。範囲の外）、`useSyncSnapshotActionHandlers.ts` が 80%（34・58 行目の `finally`。設計書の決めたこと 10・未確認の点）。

Run: `npx jest --coverage --collectCoverageFrom=src/features/settings/state/useCloudSyncActions.ts --collectCoverageFrom=src/features/sync/useSyncSnapshotActionHandlers.ts`
Expected: 全件 PASS（変更前は 1363 スイート・7474 件。足した後は 7477 件の見込み）。未実行の行が無い。全体での分岐の率を「実装の結果」に書く。

- [x] **Step 2: 変異 1〜21**

1. 控えを取る。

   ```sh
   mkdir -p /private/tmp/claude-501/s/323146816349/scratchpad/impl49
   cp src/features/settings/state/useCloudSyncActions.ts src/features/sync/useSyncSnapshotActionHandlers.ts /private/tmp/claude-501/s/323146816349/scratchpad/impl49/
   ```

   元のコードで `useCloudSyncActions.test.tsx` が 4 件、`useSyncSnapshotActionHandlers.test.tsx` が 5 件すべて通ることを確かめておく。

2. 設計書の「変異の一覧」の変異を 1 つずつ入れる。U は `src/features/settings/state/useCloudSyncActions.ts`、H は `src/features/sync/useSyncSnapshotActionHandlers.ts`。`git checkout`・`git stash` は使わない。元と変異は環境変数で渡し、`\Q…\E` で `(`・`)`・`.` を正規表現として解釈させない（空白・`=>`・`;` を含むので、シェルの引用の崩れを避ける）。

   ```sh
   FROM='await applySyncSnapshot(snapshotId);' TO='await Promise.resolve(applySyncSnapshot(snapshotId)).catch(() => undefined);' perl -i -pe 's/\Q$ENV{FROM}\E/$ENV{TO}/ if $. == 27' src/features/sync/useSyncSnapshotActionHandlers.ts
   ```

   変異 10・16・19 は 2 行を書き換えるので、2 回実行する（10 は 35 行目の `setActiveSnapshotId(null);` → `void 0;` と、30 行目の `return true;` → `setActiveSnapshotId(null); return true;`。16 は 59 行目と 54 行目に同じ書き換え。19 は 32 行目の `alert(texts.snapshotManager.applyFailed);` → `void 0;` と、35 行目の `setActiveSnapshotId(null);` → `setActiveSnapshotId(null); alert(texts.snapshotManager.applyFailed);`）。

   失敗を握りつぶす変異 1・5・12 は、`Promise.resolve` で包む形で入れる。`await f().catch(…)` の形では、既定のモックが `undefined` を返すので、成功のテストが TypeError で落ちる（設計書の決めたこと 7。下書きで起きた）。

3. `diff /private/tmp/claude-501/s/323146816349/scratchpad/impl49/<ファイル名> <ファイル>` で、狙いの行だけ（10・16・19 は 2 行）が変わったことを確かめる。
4. 対象のテストファイル全体（U は `npx jest src/features/settings/__tests__/useCloudSyncActions.test.tsx`、H は `npx jest src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`）で、落ちた件数が設計書の「全体」（どれも 1 件）と同じであること、狙いのケースが落ちたこと、失敗のメッセージが下の表の expect で、受け取った値が表と同じであることを確かめる。
5. `-t '<パターン>'` を付けて同じファイルを実行し、U は `Tests: 1 failed, 3 skipped, 4 total`、H は `Tests: 1 failed, 4 skipped, 5 total` になることを確かめる（パターンが狙いのテストの 1 件だけに当たり、それが落ちる）。パターンは次のとおり。
   - 変異 1〜4: `upload 失敗時に`（「upload 成功時に…」「download 失敗時に…」には当たらない）
   - 変異 5〜10: `履歴適用失敗時に`
   - 変異 11・19: `履歴適用成功時に`
   - 変異 12〜16: `履歴削除失敗時に`
   - 変異 17・20: `履歴削除成功時に`
   - 変異 18・21: `upload 成功時に`（「upload 失敗時に…」には当たらない）

   どのパターンも、変異を入れない状態で U は `Tests: 3 skipped, 1 passed, 4 total`、H は `Tests: 4 skipped, 1 passed, 5 total` になり、1 件だけに当たることを確かめた（2026-12-08。変異 18 の `upload 成功時に` は、変異 18〜20 を足す前の確認なので含まない）。実装でも、`upload 成功時に` を含めて、変異を入れる前に同じ件数になることを確かめる。

6. `cp` で控えから書き戻し、`cmp` で一致することを確かめる。

変異ごとの落ちる expect と受け取った値は次のとおり（変異 1〜17 は 2026-12-08 にプランの全コードを入れて実測した。変異 18〜20 は成功のテストに確認を足す前の実測が無く、実装で実測した値を書いた。変異 21 は PR レビュー第 1 周で実測した値を書いた）。行番号はテストを足すとずれるので、狙いのテストの中の「どの expect か」で書く。`-t` 単独で実行しても、同じ expect が同じ値で落ちる。`not.toHaveBeenCalledWith` が落ちたとき、Jest は期待に一致した呼び出しだけを `Received <何回目>:` で表示し、全体の回数を `Number of calls:` で表示する（ほかの呼び出しは表示しない。呼び出しが 1 回だけでそれが一致したときは `Received` の行も出ず、`Number of calls: 1` だけになる）。

| 変異 | 狙いのテスト  | 落ちる expect                                                  | 受け取った値                                                                                                                         |
| ---- | ------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | upload の失敗 | `toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`        | `"✅ クラウドへのアップロードが完了しました"`（1 回）                                                                                |
| 2    | upload の失敗 | `not.toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadSuccess)`  | 一致した 1 回目だけが出る: `Received 1: "✅ クラウドへのアップロードが完了しました"`、`Number of calls: 2`                           |
| 3    | upload の失敗 | `toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`        | 呼び出し 0 回                                                                                                                        |
| 4    | upload の失敗 | `expect(console.error).toHaveBeenCalledWith(error)`            | 呼び出し 0 回                                                                                                                        |
| 5    | 適用の失敗    | `toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`      | `"同期履歴を適用します。画面を再読み込みします。"`（1 回）                                                                           |
| 6    | 適用の失敗    | `not.toHaveBeenCalledWith(texts.snapshotManager.applySuccess)` | 一致した 1 回目だけが出る: `Received 1: "同期履歴を適用します。画面を再読み込みします。"`、`Number of calls: 2`                      |
| 7    | 適用の失敗    | `expect(reloadAfterDownload).not.toHaveBeenCalled()`           | 呼び出し 1 回                                                                                                                        |
| 8    | 適用の失敗    | `toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`      | 呼び出し 0 回                                                                                                                        |
| 9    | 適用の失敗    | `expect(applied).toBe(false)`                                  | `true`                                                                                                                               |
| 10   | 適用の失敗    | `expect(setActiveSnapshotId.mock.calls).toEqual(…)`            | `[["snapshot-1"]]`（`[null]` の 3 行が足りない差分）                                                                                 |
| 11   | 適用の成功    | `expect(applied).toBe(true)`                                   | `false`                                                                                                                              |
| 12   | 削除の失敗    | `toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)`     | 呼び出し 0 回                                                                                                                        |
| 13   | 削除の失敗    | `expect(setSnapshots).not.toHaveBeenCalled()`                  | 呼び出し 1 回                                                                                                                        |
| 14   | 削除の失敗    | `toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)`     | `"同期履歴の適用に失敗しました"`（1 回）                                                                                             |
| 15   | 削除の失敗    | `expect(deleted).toBe(false)`                                  | `true`                                                                                                                               |
| 16   | 削除の失敗    | `expect(setActiveSnapshotId.mock.calls).toEqual(…)`            | `[["snapshot-1"]]`                                                                                                                   |
| 17   | 削除の成功    | `expect(deleted).toBe(true)`                                   | `false`                                                                                                                              |
| 18   | upload の成功 | `not.toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`    | 一致した 2 回目だけが出る: `Received 2: "❌ アップロードに失敗しました。通信環境を確認して再度お試しください"`、`Number of calls: 2` |
| 19   | 適用の成功    | `not.toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`  | 一致した 2 回目だけが出る: `Received 2: "同期履歴の適用に失敗しました"`、`Number of calls: 2`                                        |
| 20   | 削除の成功    | `not.toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)` | `Received` の行は出ない（呼び出しが一致した 1 回だけのため）。`Expected: not "同期履歴の削除に失敗しました"`、`Number of calls: 1`   |
| 21   | upload の成功 | `expect(console.error).not.toHaveBeenCalled()`                 | `Expected number of calls: 0`、`Received number of calls: 1`、`1: "x"`                                                               |

- 1 と 3、5 と 8、12 と 14 は同じ expect で落ちる。受け取った値で見分ける（1・5 は成功の文言、3・8・12 は 0 回、14 は別の失敗の文言）。
- ほかの組は、落ちる expect が違う（11 と 19、17 と 20 は同じ成功のテストで落ちるが、11・17 は戻り値の `toBe(true)`、19・20 は失敗の alert の `not.toHaveBeenCalledWith`。18 と 21 も同じ upload の成功のテストで落ちるが、18 は `uploadError` の alert の `not.toHaveBeenCalledWith`、21 は `console.error` の `not.toHaveBeenCalled()`）。

全部終わったら、本番の 2 ファイルが控えと `cmp` で一致し、`git status --short` で本番のコードに差分が無いことを確かめる。2 つのテストファイルをもう一度実行し、4 件・5 件 PASS を確かめる。結果は変異ごとに、ファイルと行番号、落ちたテスト（全体の件数）、落ちた expect、受け取った値、`-t` 単独の結果の表にして、このプランの末尾の「実装の結果」に書く。

- [x] **Step 3: 検証**

Run: `npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl49/verify.txt 2>&1; echo "exit=$?"`
Expected: `exit=0`。`git status --short` で、変わったのは 2 つのテストファイルと設計書・このプランだけ。コミットはしない（`/commit-ja` で行う）。

## 実装の結果

（実装時点の記録。後の変更と、変更の後に確かめ直した結果は「実装の後に変わった点」を参照。）

### テストの件数

- `useCloudSyncActions.test.tsx`: 4 件 PASS（3 件から 4 件。upload の成功のテストの名前を直した）。
- `useSyncSnapshotActionHandlers.test.tsx`: 5 件 PASS（3 件から 5 件。適用・削除の成功のテストの名前を直した）。
- prettier は `useSyncSnapshotActionHandlers.test.tsx` だけを整形した（`useCloudSyncActions.test.tsx` は変わらなかった）。eslint（`--max-warnings 0`）と `npx tsc --noEmit -p tsconfig.test.json` はエラーなし。

### カバレッジ

2 つのテストファイルだけ（2 スイート・9 件 PASS）:

| ファイル                           | 文   | 分岐   | 関数 | 行   | 未実行の分岐                               |
| ---------------------------------- | ---- | ------ | ---- | ---- | ------------------------------------------ |
| `useCloudSyncActions.ts`           | 100% | 88.88% | 100% | 100% | 27 行目（download の成功の続き。範囲の外） |
| `useSyncSnapshotActionHandlers.ts` | 100% | 80%    | 100% | 100% | 34・58 行目（`finally`。決めたこと 10）    |

全体（`npx jest --coverage --collectCoverageFrom=<2 ファイル>`）: 1363 スイート・7477 件のうち 7476 件 PASS、1 件 FAIL。落ちたのは今回と関係の無い `src/features/account-admin/__tests__/accountAdminLogic.test.tsx` の「useAccountAdminDataが管理者なら一覧を読み込む」で、`waitFor` の中の `expect(result.current.loading).toBe(false)` が時間切れになった（このファイルの実行に 918 秒かかっていた）。そのファイルだけをもう一度実行すると 6 件すべて PASS し、後の `npm run verify` でも PASS した。2 ファイルとも文・関数・行は 100% で、未実行の行は無い。分岐は `useCloudSyncActions.ts` が 88.88%（9 個のうち 8 個。27 行目）、`useSyncSnapshotActionHandlers.ts` が 87.5%（16 個のうち 14 個。34・58 行目）、2 ファイル合わせて 88%（25 個のうち 22 個）。全体で測ると `useSyncSnapshotActionHandlers.ts` の分岐の数が 2 ファイルだけのとき（10 個）より多いが、count 0 の分岐は同じ 34・58 行目の 2 個だった。

### 変異

控えは `/private/tmp/claude-501/s/323146816349/scratchpad/impl49/` に取った。変異を入れる前に、`-t` の 6 つのパターン（`upload 失敗時に`・`upload 成功時に`・`履歴適用失敗時に`・`履歴適用成功時に`・`履歴削除失敗時に`・`履歴削除成功時に`）がどれも 1 件だけに当たる（U は `3 skipped, 1 passed, 4 total`、H は `4 skipped, 1 passed, 5 total`）ことを確かめた。変異は行番号を指定した perl（元と変異は環境変数で渡して `\Q…\E`）で入れ、diff で狙いの行だけ（10・16・19 は 2 行、ほかは 1 行）が変わったことを確かめた。毎回、控えから書き戻して `cmp` で一致した。補助スクリプトは、変異の表を awk で欄ごとに取り、まず変異 1 だけで書き戻しが効くことを確かめてから、残りの 19 個を回した。

「全体」は対象のテストファイル全体の結果（U は 4 件、H は 5 件）。`-t` 単独では、落ちた expect と受け取った値は全体のときと同じだった。

| 変異                     | ファイル・行 | 落ちたテスト（全体の件数）              | 落ちた expect                                                  | 受け取った値                                                                                                                         | -t 単独                      |
| ------------------------ | ------------ | --------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 1                        | U 12         | upload 失敗時に…（1 failed, 3 passed）  | `toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`        | `Received: "✅ クラウドへのアップロードが完了しました"`、`Number of calls: 1`                                                        | 1 failed, 3 skipped, 4 total |
| 2                        | U 12         | upload 失敗時に…（1 failed, 3 passed）  | `not.toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadSuccess)`  | 一致した 1 回目だけが出る: `Received 1: "✅ クラウドへのアップロードが完了しました"`、`Number of calls: 2`                           | 1 failed, 3 skipped, 4 total |
| 3                        | U 16         | upload 失敗時に…（1 failed, 3 passed）  | `toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`        | `Number of calls: 0`                                                                                                                 | 1 failed, 3 skipped, 4 total |
| 4                        | U 15         | upload 失敗時に…（1 failed, 3 passed）  | `expect(console.error).toHaveBeenCalledWith(error)`            | `Number of calls: 0`                                                                                                                 | 1 failed, 3 skipped, 4 total |
| 5                        | H 27         | 履歴適用失敗時に…（1 failed, 4 passed） | `toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`      | `Received: "同期履歴を適用します。画面を再読み込みします。"`、`Number of calls: 1`                                                   | 1 failed, 4 skipped, 5 total |
| 6                        | H 27         | 履歴適用失敗時に…（1 failed, 4 passed） | `not.toHaveBeenCalledWith(texts.snapshotManager.applySuccess)` | 一致した 1 回目だけが出る: `Received 1: "同期履歴を適用します。画面を再読み込みします。"`、`Number of calls: 2`                      | 1 failed, 4 skipped, 5 total |
| 7                        | H 27         | 履歴適用失敗時に…（1 failed, 4 passed） | `expect(reloadAfterDownload).not.toHaveBeenCalled()`           | `Received number of calls: 1`                                                                                                        | 1 failed, 4 skipped, 5 total |
| 8                        | H 32         | 履歴適用失敗時に…（1 failed, 4 passed） | `toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`      | `Number of calls: 0`                                                                                                                 | 1 failed, 4 skipped, 5 total |
| 9                        | H 33         | 履歴適用失敗時に…（1 failed, 4 passed） | `expect(applied).toBe(false)`                                  | `true`                                                                                                                               | 1 failed, 4 skipped, 5 total |
| 10                       | H 35・30     | 履歴適用失敗時に…（1 failed, 4 passed） | `expect(setActiveSnapshotId.mock.calls).toEqual(…)`            | `[["snapshot-1"]]`（差分は `- Expected - 3`・`+ Received + 0`。`[null]` の 3 行が足りない）                                          | 1 failed, 4 skipped, 5 total |
| 11                       | H 30         | 履歴適用成功時に…（1 failed, 4 passed） | `expect(applied).toBe(true)`                                   | `false`                                                                                                                              | 1 failed, 4 skipped, 5 total |
| 12                       | H 50         | 履歴削除失敗時に…（1 failed, 4 passed） | `toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)`     | `Number of calls: 0`                                                                                                                 | 1 failed, 4 skipped, 5 total |
| 13                       | H 50         | 履歴削除失敗時に…（1 failed, 4 passed） | `expect(setSnapshots).not.toHaveBeenCalled()`                  | `Received number of calls: 1`                                                                                                        | 1 failed, 4 skipped, 5 total |
| 14                       | H 56         | 履歴削除失敗時に…（1 failed, 4 passed） | `toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)`     | `Received: "同期履歴の適用に失敗しました"`、`Number of calls: 1`                                                                     | 1 failed, 4 skipped, 5 total |
| 15                       | H 57         | 履歴削除失敗時に…（1 failed, 4 passed） | `expect(deleted).toBe(false)`                                  | `true`                                                                                                                               | 1 failed, 4 skipped, 5 total |
| 16                       | H 59・54     | 履歴削除失敗時に…（1 failed, 4 passed） | `expect(setActiveSnapshotId.mock.calls).toEqual(…)`            | `[["snapshot-1"]]`（差分は `- Expected - 3`・`+ Received + 0`）                                                                      | 1 failed, 4 skipped, 5 total |
| 17                       | H 54         | 履歴削除成功時に…（1 failed, 4 passed） | `expect(deleted).toBe(true)`                                   | `false`                                                                                                                              | 1 failed, 4 skipped, 5 total |
| 18                       | U 13         | upload 成功時に…（1 failed, 3 passed）  | `not.toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError)`    | 一致した 2 回目だけが出る: `Received 2: "❌ アップロードに失敗しました。通信環境を確認して再度お試しください"`、`Number of calls: 2` | 1 failed, 3 skipped, 4 total |
| 19                       | H 32・35     | 履歴適用成功時に…（1 failed, 4 passed） | `not.toHaveBeenCalledWith(texts.snapshotManager.applyFailed)`  | 一致した 2 回目だけが出る: `Received 2: "同期履歴の適用に失敗しました"`、`Number of calls: 2`                                        | 1 failed, 4 skipped, 5 total |
| 20                       | H 54         | 履歴削除成功時に…（1 failed, 4 passed） | `not.toHaveBeenCalledWith(texts.snapshotManager.deleteFailed)` | `Received` の行は出ない（一致した 1 回だけのため）。`Expected: not "同期履歴の削除に失敗しました"`、`Number of calls: 1`             | 1 failed, 4 skipped, 5 total |
| 21（PR レビュー第 1 周） | U 12         | upload 成功時に…（1 failed, 3 passed）  | `expect(console.error).not.toHaveBeenCalled()`                 | `Expected number of calls: 0`、`Received number of calls: 1`、`1: "x"`                                                               | 1 failed, 3 skipped, 4 total |

- 20 個すべてが、狙いのテストの 1 件だけで、表の expect で落ちた。1 と 3、5 と 8、12 と 14 は同じ expect で落ち、受け取った値で見分けられた。
- 変異 18〜20 は、テストを足す前の既存のテスト（3 件・3 件）では全件通った（生き残った）。
- 予定と違ったのは変異 20 の受け取った値だけ。プランを直した時点では `Received 1: …` が出る見込みだったが、呼び出しが 1 回だけでそれが一致したとき、Jest は `Received` の行を出さなかった。プランの表と設計書を実測に合わせて直した。
- 全部終わった後、本番の 2 ファイルは控えと `cmp` で一致し、`git diff --stat` は 2 つのテストファイルだけだった。2 つのテストファイルをもう一度実行して 4 件・5 件 PASS だった。

### 検証

`npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl49/verify.txt 2>&1; echo "exit=$?"` は `exit=0`。Jest は `Test Suites: 1363 passed, 1363 total`、`Tests: 7477 passed, 7477 total`（1 回目で結果のまとめが出たので、再実行はしていない）。build も通った。

## 実装の後に変わった点

- ローカルレビュー第 1 周で、設計書の「未確認の点」を実装の結果（変異 20 個の結果と、全体での分岐の率）に合わせて直した。
- ローカルレビュー第 2 周で、設計書の変異の表の前置きに、20 個すべてを実装で入れ直して確かめたことと、「落ちるケース」の数字が「確かめるケース」の番号であることを書き足した。
- ローカルレビューの 2 周では、テストと本番のコードは変えていないので、確かめ直しはしていない。
- PR レビュー第 1 周で、upload の成功のテストが `console.error` を呼ばないことを確かめていないと指摘された。U 12 行目を `await uploadToFirestore(); console.error("x");` にする変異（変異 21）が、それまでのテストの全件（`useCloudSyncActions.test.tsx` の 4 件）で通る（生き残る）ことを実測した。そのため、upload の成功のテストの最後に `expect(console.error).not.toHaveBeenCalled();` を足し、名前を「upload 成功時に upload を実行して成功 alert を出し、失敗の alert も error の記録も出さない」に直した（設計書の決めたこと 12）。先頭の「upload 成功時に」は変わらないので、`-t` のパターンはそのまま使える。変異 21 を入れた状態で足した確認が落ち、変異を入れない状態で 4 件すべて通ることを確かめた。テストの件数は変わらず（4 件・5 件、合わせて 9 件）、変異は 20 個から 21 個になった。「実装の結果」の本文は実装時点の記録として残し、表にだけ変異 21 の行を足した。
- 控えは `/private/tmp/claude-501/s/323146816349/scratchpad/prfix49a/` に取り、変異は行番号を指定した perl で入れ、diff で狙いの行だけが変わったことを確かめた。毎回、控えから書き戻して `cmp` で一致した。確かめ直した結果は次のとおり。
  - 変異 21: `useCloudSyncActions.test.tsx` 全体で「upload 成功時に…」の 1 件だけが落ちた（`1 failed, 3 passed, 4 total`）。落ちた expect は `expect(console.error).not.toHaveBeenCalled()` で、受け取った値は `Expected number of calls: 0`・`Received number of calls: 1`・`1: "x"`。`-t "upload 成功時に"` では `1 failed, 3 skipped, 4 total`。
  - U の変異 1・2・3・4・18 を入れ直し、どれも前と同じテストの 1 件だけ（全体で `1 failed, 3 passed`、`-t` で `1 failed, 3 skipped, 4 total`）が、前と同じ expect・同じ受け取った値で落ちた（1 は `uploadError` の `toHaveBeenCalledWith` で `Received: "✅ クラウドへのアップロードが完了しました"`・`Number of calls: 1`、2 は `uploadSuccess` の `not.toHaveBeenCalledWith` で `Received 1`・`Number of calls: 2`、3 は `uploadError` の `toHaveBeenCalledWith` で `Number of calls: 0`、4 は `console.error` の `toHaveBeenCalledWith(error)` で `Number of calls: 0`、18 は成功のテストの `uploadError` の `not.toHaveBeenCalledWith` で `Received 2`・`Number of calls: 2`）。H のテストと本番のコードは変えていないので、H の変異は入れ直していない。
- PR レビュー第 2 周で、次の 3 点を直した。テストの中身と本番のコードは変えていない。
  - upload の成功のテストの名前を、失敗のテストの「error を記録して」と同じ形の「…失敗の alert を出さず、error も記録しない」に直した（上の項目の名前は第 1 周の時点のもの）。`-t "upload 成功時に"` は今も 1 件だけに当たる（`3 skipped, 1 passed, 4 total`）。
  - このプランの Goal・ファイルの説明・冒頭の確かめた範囲・Task 1 の見出しに、`console.error` を呼ばない確認（変異 21）が PR レビュー第 1 周で足したものであることを書き足した。
  - 設計書の「カードの書く振る舞いとコードの照合」の節に、テスト名が変更前の名前であることを注記した。
