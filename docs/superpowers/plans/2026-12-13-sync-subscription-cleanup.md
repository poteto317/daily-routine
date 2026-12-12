# 古い通知購読の定期削除 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。手順はチェックボックス（`- [ ]`）。

**Goal:** 270 日より更新が古い `notificationSubscriptions` を毎日の `cleanupNotifications` で削除する（カード #82）。

**Architecture:** 閾値の計算を `cleanup-helpers/date.ts`、削除を `cleanup-helpers/subscriptions.ts` に置き、`notificationCleanup.ts` が通知履歴の削除と並行して呼ぶ。

**設計書:** `docs/superpowers/specs/2026-12-13-sync-subscription-cleanup-design.md`

## Global Constraints

- `updatedAt < 実行時点の 270 日前` だけを削除する。
- `where("updatedAt","<",閾値).select().limit(500)`。500 件取れた間は繰り返し、1 回の実行は 20 バッチまで。
- 削除には `{ lastUpdateTime: doc.updateTime }` を付ける。コミットが失敗したら打ち切ってエラー。
- 通知履歴と購読の削除は `Promise.allSettled` で並行し、両方の終了後に失敗を投げる。`timeoutSeconds: 300`。
- インデックス、ルール、クライアントは変えない。
- テストを先に書いて失敗を確かめる。実装者はコミットしない。コメントは日本語。

---

### Task 1: 古い購読の削除

**Files:**

- Create: `firebase-functions/src/cleanup-helpers/subscriptions.ts`、`firebase-functions/src/cleanup-helpers/__tests__/subscriptions.test.ts`
- Modify: `cleanup-helpers/date.ts`、`cleanup-helpers/index.ts`、`notificationCleanup.ts`、`__tests__/functionEntrypoints.test.ts`、`firebase-functions/README.md`、`docs/04-reference/features.md`

**Interfaces:**

- `getSubscriptionThresholdDate(): Date`
- `deleteStaleSubscriptions(db: Firestore, thresholdDate: Date): Promise<number>`

- [ ] **Step 1: 失敗するテストを書く**

`subscriptions.test.ts`:

```ts
/** @jest-environment node */
import type { Firestore } from "../../adminSdk";
import { getSubscriptionThresholdDate } from "../date";
import { deleteStaleSubscriptions } from "../subscriptions";

afterEach(() => {
  jest.useRealTimers();
});

it("閾値は実行時点の 270 日前", () => {
  jest.useFakeTimers({ now: new Date("2026-12-13T00:00:00+09:00") });
  expect(getSubscriptionThresholdDate()).toEqual(
    new Date("2026-03-18T00:00:00+09:00"),
  );
});

/** pages の順に問い合わせ結果を返す fake */
const makeDb = (pages: number[], failCommitAt?: number) => {
  let page = 0;
  const get = jest.fn(async () => {
    const size = pages[page] ?? 0;
    const current = page;
    page += 1;
    return {
      docs: Array.from({ length: size }, (_, i) => ({
        ref: `ref-${current}-${i}`,
        updateTime: `time-${current}-${i}`,
      })),
    };
  });
  const limit = jest.fn(() => ({ get }));
  const select = jest.fn(() => ({ limit }));
  const where = jest.fn(() => ({ select }));
  const collection = jest.fn(() => ({ where }));
  const remove = jest.fn();
  let commits = 0;
  const commit = jest.fn(async () => {
    if (commits++ === failCommitAt) throw new Error("precondition");
  });
  const batch = jest.fn(() => ({ delete: remove, commit }));
  return {
    db: { collection, batch } as unknown as Firestore,
    collection,
    where,
    select,
    limit,
    get,
    remove,
    commit,
  };
};

const threshold = new Date("2026-03-18T00:00:00+09:00");

it("古い購読を更新時刻の前提条件を付けて削除し、件数を返す", async () => {
  const fake = makeDb([2]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(2);
  expect(fake.collection).toHaveBeenCalledWith("notificationSubscriptions");
  expect(fake.where).toHaveBeenCalledWith("updatedAt", "<", threshold);
  expect(fake.select).toHaveBeenCalledWith();
  expect(fake.limit).toHaveBeenCalledWith(500);
  expect(fake.remove.mock.calls).toEqual([
    ["ref-0-0", { lastUpdateTime: "time-0-0" }],
    ["ref-0-1", { lastUpdateTime: "time-0-1" }],
  ]);
  expect(fake.commit).toHaveBeenCalledTimes(1);
});

it("該当が無ければコミットしない", async () => {
  const fake = makeDb([0]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(0);
  expect(fake.commit).not.toHaveBeenCalled();
});

it("500 件取れた間は繰り返す", async () => {
  const fake = makeDb([500, 500, 3]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(
    1003,
  );
  expect(fake.commit).toHaveBeenCalledTimes(3);
  expect(fake.get).toHaveBeenCalledTimes(3);
});

it("1 回の実行は 20 バッチで打ち切る", async () => {
  const fake = makeDb(Array(25).fill(500));
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(
    10000,
  );
  expect(fake.commit).toHaveBeenCalledTimes(20);
});

it("コミットが失敗したらそこで打ち切る", async () => {
  const fake = makeDb([500, 500, 500], 1);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).rejects.toThrow(
    "precondition",
  );
  expect(fake.get).toHaveBeenCalledTimes(2);
});
```

`functionEntrypoints.test.ts`: `../cleanup-helpers` のモックに `getSubscriptionThresholdDate: jest.fn()` と `deleteStaleSubscriptions: jest.fn()` を足し（import も）、`cleanupNotifications` の describe の `beforeEach` で `deleteStaleSubscriptions` を `mockResolvedValue(0)` にする。

既存テスト「削除が失敗したら例外を投げ、件数ログは出さない」は、購読側の件数ログが出るため、`expect(logger.info).not.toHaveBeenCalled()` を `expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining("old notifications"))` に変える。

あわせて次の 2 点を直す。

- 既存テスト「毎日 0 時（JST）に東京リージョンで起動する」は options を `toEqual` で比べるので、期待値に `timeoutSeconds: 300` を足す。
- ファイルの 2 行目にある `/** @jest-environment node */` は効いていない（jsdom で実行される）ので、1 行目へ移す。

次を加える（`logger.error` を使うので、logger のモックに `error` が無ければ足す）。

```ts
it("購読の閾値を渡して削除し、件数を出す。制限時間は 300 秒", async () => {
  const threshold = new Date("2026-03-18T00:00:00+09:00");
  jest.mocked(getSubscriptionThresholdDate).mockReturnValue(threshold);
  jest.mocked(deleteOldNotifications).mockResolvedValue(0);
  jest.mocked(deleteStaleSubscriptions).mockResolvedValue(3);
  const fn = capture(cleanupNotifications(db));

  await fn.handler();

  expect(fn.options).toMatchObject({ timeoutSeconds: 300 });
  expect(deleteStaleSubscriptions).toHaveBeenCalledWith(db, threshold);
  expect(logger.info).toHaveBeenCalledWith("Deleted 3 stale subscriptions");
});

it("履歴の削除が失敗しても、購読の削除の完了を待ってから失敗にする", async () => {
  let finish: (count: number) => void = () => {};
  jest
    .mocked(deleteStaleSubscriptions)
    .mockReturnValue(new Promise<number>((resolve) => (finish = resolve)));
  jest.mocked(deleteOldNotifications).mockRejectedValue(new Error("history"));
  let settled = false;
  const run = capture(cleanupNotifications(db)).handler();
  const observed = run.finally(() => (settled = true));
  observed.catch(() => {});

  await new Promise((resolve) => setImmediate(resolve));
  expect(settled).toBe(false);
  finish(1);
  await expect(observed).rejects.toThrow("history");
  expect(logger.error).toHaveBeenCalled();
});

it("購読の削除が失敗しても履歴の削除は実行し、失敗にする", async () => {
  jest.mocked(deleteOldNotifications).mockResolvedValue(2);
  jest.mocked(deleteStaleSubscriptions).mockRejectedValue(new Error("subs"));

  await expect(capture(cleanupNotifications(db)).handler()).rejects.toThrow(
    "subs",
  );
  expect(logger.info).toHaveBeenCalledWith("Deleted 2 old notifications");
});
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npm test -- firebase-functions/src/cleanup-helpers firebase-functions/src/__tests__/functionEntrypoints`
Expected: FAIL

- [ ] **Step 3: 実装する**

`date.ts` に追加:

```ts
/** 使われていない端末の登録を残す日数。FCM が未使用の Android トークンを失効させる期間に合わせる */
const SUBSCRIPTION_RETENTION_DAYS = 270;

export const getSubscriptionThresholdDate = (): Date => {
  const thresholdDate = new Date();
  thresholdDate.setDate(thresholdDate.getDate() - SUBSCRIPTION_RETENTION_DAYS);
  return thresholdDate;
};
```

`subscriptions.ts`:

```ts
import type { Firestore } from "../adminSdk";
import { NOTIFICATION_SUBSCRIPTIONS_COLLECTION } from "../constants";

const BATCH_SIZE = 500;
/** 1 回の実行の上限（10,000 件）。残りは翌日に削除する */
const MAX_BATCHES_PER_RUN = 20;

/** 閾値より更新が古い端末の登録を削除する */
export const deleteStaleSubscriptions = async (
  db: Firestore,
  thresholdDate: Date,
): Promise<number> => {
  const query = db
    .collection(NOTIFICATION_SUBSCRIPTIONS_COLLECTION)
    .where("updatedAt", "<", thresholdDate)
    .select()
    .limit(BATCH_SIZE);
  let deleted = 0;
  for (let i = 0; i < MAX_BATCHES_PER_RUN; i += 1) {
    const { docs } = await query.get();
    if (docs.length === 0) break;
    const batch = db.batch();
    for (const doc of docs) {
      // 取得した後に更新された登録は消さない。失敗したら翌日の実行でやり直す
      batch.delete(doc.ref, { lastUpdateTime: doc.updateTime });
    }
    await batch.commit();
    deleted += docs.length;
    if (docs.length < BATCH_SIZE) break;
  }
  return deleted;
};
```

`index.ts` で `getSubscriptionThresholdDate` と `deleteStaleSubscriptions` を export する。

`notificationCleanup.ts`: `onSchedule` の設定に `timeoutSeconds: 300` を足し、ハンドラを次にする（JSDoc は「古い通知履歴と使われていない端末の登録を削除」に直す）。

```ts
    async () => {
      // 片方の失敗でもう片方が止まらないようにする
      const results = await Promise.allSettled([
        deleteOldNotifications(db, getCleanupThresholdDate()).then((count) =>
          logger.info(`Deleted ${count} old notifications`),
        ),
        deleteStaleSubscriptions(db, getSubscriptionThresholdDate()).then(
          (count) => logger.info(`Deleted ${count} stale subscriptions`),
        ),
      ]);
      const failures = results.flatMap((result) =>
        result.status === "rejected" ? [result.reason] : [],
      );
      if (failures.length === 0) return;
      failures.forEach((reason) => logger.error("Cleanup failed", reason));
      throw failures[0];
    },
```

`firebase-functions/README.md` の 3 か所（冒頭の関数一覧の表の `cleanupNotifications` の行、構成図の `cleanup-helpers/` の説明、「### 4. 通知系関数」の `cleanupNotifications` の箇条書き）と、`docs/04-reference/features.md` の通知の節（端末登録 10 件の行の次）に追記する: 「270 日更新の無い端末登録は、毎日の `cleanupNotifications` で削除する。」

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test && npm run lint && npm run typecheck && (cd firebase-functions && npm run build) && npm run build`
Expected: すべて成功

---

## PR 本文への引き継ぎ（`/pr-ja`）

- デプロイは `firebase deploy --only functions:cleanupNotifications`。ルールとインデックスの変更は無い。
