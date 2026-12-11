# 通知履歴の日次削除を 500 件単位のバッチにする 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** `deleteOldNotifications` が 500 件を超える対象でも削除を完了する（カード #63）。Firestore WriteBatch 上限（500）ごとに commit する。

**Architecture:** 既存の 1 クエリ取得は維持。取得した docs を `FIRESTORE_BATCH_LIMIT = 500` でスライスし、チャンクごとに `db.batch()` → `delete` → `commit`。成功時のみ合計件数を返す。途中失敗は部分件数を返さず throw（成功済みチャンクの削除は確定のまま）。設計: `docs/superpowers/specs/2026-12-12-notification-cleanup-batch-design.md`。

**Tech Stack:** Firebase Admin / firebase-functions、TypeScript、Jest（`npm test -- <path>`、`TZ=Asia/Tokyo`）

## Global Constraints

- WriteBatch 1 回あたり最大 **500** 操作。定数名 `FIRESTORE_BATCH_LIMIT`。
- BulkWriter・クエリページング・実行キャップは導入しない（設計どおり）。
- executor に logger を足さない。失敗は throw。成功時のみ削除件数を返す。
- コミットはこのプランでは行わない（後段 `/commit-ja`）。
- 作業ブランチ: `feat/notification-cleanup-batch`（main から切る）。
- 関連知見: L-001（成否を伝える＝失敗は throw）。

## File Structure

- Modify: `firebase-functions/src/cleanup-helpers/executor.ts` — チャンク commit。
- Modify: `firebase-functions/src/cleanup-helpers/__tests__/cleanup.test.ts` — 501 / 500 / 途中失敗 / 既存ケース。
- Modify: `firebase-functions/src/__tests__/functionEntrypoints.test.ts` — 削除失敗時は handler が reject し `logger.info` を呼ばない（L-001）。
- 変更しない: `notificationCleanup.ts`（本番コード）、`date.ts`、コレクション名・クエリ条件。

---

### Task 1: 失敗するテストを先に書く（501 件で 2 commit）

**Files:**

- Modify: `firebase-functions/src/cleanup-helpers/__tests__/cleanup.test.ts`

**Interfaces:**

- Consumes: `deleteOldNotifications(db, thresholdDate): Promise<number>`
- Produces: 501 件で `batch` 工場が 2 回・各 commit 1 回・全 ref が delete される断言

- [x] **Step 1: makeDb を複数 batch に対応させる**

`db.batch` が呼ばれるたびに新しい `{ delete, commit }` を返し、生成した batch を配列で控えるようにする（単一共有 batch のままだと 2 チャンクを区別できない）。

- [x] **Step 2: 501 件のテストを追加する**

```ts
it("501 件なら 500 と 1 の 2 バッチで削除する", async () => {
  const refs = Array.from({ length: 501 }, (_, i) => `ref-${i}`);
  const { db, batches } = makeDb(refs);

  await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(501);

  expect(batches).toHaveLength(2);
  expect(batches[0].delete).toHaveBeenCalledTimes(500);
  expect(batches[1].delete).toHaveBeenCalledTimes(1);
  expect(batches[0].commit).toHaveBeenCalledTimes(1);
  expect(batches[1].commit).toHaveBeenCalledTimes(1);
  const deletedRefs = batches.flatMap((b) =>
    b.delete.mock.calls.map((c: [string]) => c[0]),
  );
  expect(deletedRefs).toEqual(refs);
});
```

- [x] **Step 3: ちょうど 500 件は commit 1 回のテストを追加する**

```ts
it("ちょうど 500 件なら 1 バッチで削除する", async () => {
  const refs = Array.from({ length: 500 }, (_, i) => `ref-${i}`);
  const { db, batches } = makeDb(refs);

  await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(500);

  expect(batches).toHaveLength(1);
  expect(batches[0].delete).toHaveBeenCalledTimes(500);
  expect(batches[0].commit).toHaveBeenCalledTimes(1);
});
```

- [x] **Step 4: 2 チャンク目の commit 失敗で throw・部分件数は返さないテストを追加する**

```ts
it("2 チャンク目の commit が失敗したら例外を投げ、1 チャンク目は commit 済み", async () => {
  const refs = Array.from({ length: 501 }, (_, i) => `ref-${i}`);
  const { db, batches } = makeDb(refs);
  batches[1].commit.mockRejectedValue(new Error("commit failed"));

  await expect(deleteOldNotifications(db, THRESHOLD)).rejects.toThrow(
    "commit failed",
  );
  expect(batches[0].commit).toHaveBeenCalledTimes(1);
  expect(batches[1].commit).toHaveBeenCalledTimes(1);
});
```

（`makeDb` は呼び出し前に batch を予め 2 つ用意するか、`batch()` 順で配列に push したうえで 2 つ目だけ reject する。）

- [x] **Step 5: 既存の 2 件・0 件・commit 失敗テストが makeDb 変更後も通る形にする**

- [x] **Step 6: 削除失敗時に成功ログが出ないことを functionEntrypoints に追加する**

`cleanupNotifications` の describe に:

```ts
it("削除が失敗したら例外を投げ、件数ログは出さない", async () => {
  jest.mocked(getCleanupThresholdDate).mockReturnValue(THRESHOLD);
  jest
    .mocked(deleteOldNotifications)
    .mockRejectedValue(new Error("commit failed"));

  await expect(fn.handler()).rejects.toThrow("commit failed");
  expect(logger.info).not.toHaveBeenCalled();
});
```

- [x] **Step 7: テストを実行し、501 が現状実装で失敗することを確認する**

Run（リポジトリルート）:

`npm test -- firebase-functions/src/cleanup-helpers/__tests__/cleanup.test.ts`

Expected: 501 件ケースが失敗（commit 1 回のまま、または commit エラー）。`firebase-functions/package.json` に test スクリプトは無いので `cd firebase-functions && npm test` は使わない。

---

### Task 2: executor をチャンク commit に直す

**Files:**

- Modify: `firebase-functions/src/cleanup-helpers/executor.ts`

**Interfaces:**

- Consumes: `Firestore`、`thresholdDate: Date`
- Produces: 成功時 `snapshot` 相当の削除件数。途中失敗は throw

- [x] **Step 1: 定数とループを実装する**

```ts
const FIRESTORE_BATCH_LIMIT = 500;

export const deleteOldNotifications = async (
  db: Firestore,
  thresholdDate: Date,
): Promise<number> => {
  const snapshot = await db
    .collection(NOTIFICATIONS_SENT_COLLECTION)
    .where("sentAt", "<", thresholdDate)
    .get();

  const docs = snapshot.docs;
  for (let i = 0; i < docs.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = docs.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = db.batch();
    for (const doc of chunk) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }

  return docs.length;
};
```

- [x] **Step 2: テストを再実行してすべて通す**

Run（リポジトリルート）:

`npm test -- firebase-functions/src/cleanup-helpers/__tests__/cleanup.test.ts firebase-functions/src/__tests__/functionEntrypoints.test.ts`

Expected: 全ケース成功。

- [x] **Step 3: 型チェック（functions）**

Run: `npm run typecheck:functions`（ルートの script。無ければ `cd firebase-functions && npx tsc --noEmit`）  
Expected: 今回の変更起因のエラーなし。

---

## 完了前チェック

- [x] 501 件で 2 commit・全削除をテストが固定している
- [x] 500 件ちょうど・0 件・commit 失敗が通る
- [x] 設計の非対象（BulkWriter / ページング / キャップ / executor logger）を足していない
