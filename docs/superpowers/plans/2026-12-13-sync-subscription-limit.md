# syncRoutines の購読ドキュメント数の上限 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。手順はチェックボックス（`- [ ]`）。

**Goal:** 利用者ごとの `notificationSubscriptions` を 10 件までにし、超える新規登録では古いものから削除する（カード #81）。

**Architecture:** 削除対象を選ぶ純粋関数を `sync-helpers/eviction.ts` に置き、`saveNotificationSubscription` のトランザクション内で、新規作成のときだけ問い合わせと削除を行う。

**設計書:** `docs/superpowers/specs/2026-12-13-sync-subscription-limit-design.md`

## Global Constraints

- 上限は利用者（`ownerUid`）ごとに 10 件。超過分は `updatedAt` が古い順に削除。`updatedAt` が無い・Timestamp でないものは最も古い。
- 問い合わせと削除は新規ドキュメントを作るときだけ。読み取りはすべて書き込みより先。
- 取得は `where("ownerUid","==",uid).select("updatedAt").limit(109)`。複合インデックスは足さない。
- 応答とクライアントは変えない。
- テストを先に書いて失敗を確かめる。実装者はコミットしない。コメントは日本語。

---

### Task 1: 上限と削除

**Files:**

- Create: `firebase-functions/src/sync-helpers/eviction.ts`、`firebase-functions/src/sync-helpers/__tests__/eviction.test.ts`
- Modify: `firebase-functions/src/sync-helpers/storage.ts`、`sync-helpers/__tests__/storage.test.ts`、`firebase-functions/README.md`、`docs/04-reference/features.md`

**Interfaces:**

- Produces: `MAX_SUBSCRIPTIONS_PER_OWNER = 10`、`MAX_EVICTIONS_PER_REQUEST = 100`、`type SubscriptionAge<T> = { ref: T; updatedAt: unknown }`、`selectSubscriptionsToEvict<T>(existing: SubscriptionAge<T>[]): T[]`
- `saveNotificationSubscription` のシグネチャは変えない

- [ ] **Step 1: 失敗するテストを書く**

`eviction.test.ts`:

```ts
/** @jest-environment node */
import { selectSubscriptionsToEvict } from "../eviction";

const at = (ms: number) => ({ toMillis: () => ms });
const entries = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ref: `d${i}`,
    updatedAt: at(1000 + i),
  }));

it("9 件なら何も削除しない", () => {
  expect(selectSubscriptionsToEvict(entries(9))).toEqual([]);
});

it("10 件なら最も古い 1 件を削除する（並び順に依存しない）", () => {
  expect(selectSubscriptionsToEvict(entries(10).reverse())).toEqual(["d0"]);
});

it("大きく超える場合は古い順に削除する", () => {
  expect(selectSubscriptionsToEvict(entries(12))).toEqual(["d0", "d1", "d2"]);
});

it("1 回の削除は古い順に 100 件まで", () => {
  expect(selectSubscriptionsToEvict(entries(150).reverse())).toEqual(
    Array.from({ length: 100 }, (_, i) => `d${i}`),
  );
});

it.each([undefined, null, "2026-01-01", 5])(
  "updatedAt が %p のものは最も古いとみなす",
  (updatedAt) => {
    const list = [...entries(9), { ref: "broken", updatedAt }];
    expect(selectSubscriptionsToEvict(list)).toEqual(["broken"]);
  },
);
```

`storage.test.ts`: `makeDb` に問い合わせと削除を足す（コレクションの fake に `where`、トランザクションに `delete`）。

```ts
type Stored = { ownerUid: string; updatedAt?: unknown };
// makeDb 内
const subscriptions = new Map<string, Stored>();
const limit = jest.fn((count: number) => ({ count }));
const select = jest.fn(() => ({ limit }));
let queriedOwner = "";
const where = jest.fn((_field: string, _op: string, uid: string) => {
  queriedOwner = uid;
  return { select };
});
const get = jest.fn(async (target: { id?: string; count?: number }) => {
  if (target.id !== undefined) {
    const id = target.id;
    return { exists: subscriptions.has(id), data: () => subscriptions.get(id) };
  }
  const docs = [...subscriptions]
    .filter(([, body]) => body.ownerUid === queriedOwner)
    .slice(0, target.count)
    .map(([id, body]) => ({ ref: { id }, data: () => body }));
  return { docs };
});
const remove = jest.fn((ref: { id: string }) => {
  subscriptions.delete(ref.id);
});
const collection = jest.fn(() => ({ doc, where }));
// runTransaction の tx は { get, set, delete: remove }。戻り値に get / where / select / limit / remove を足す
```

追加するテスト:

```ts
const seed = (
  subscriptions: Map<string, { ownerUid: string; updatedAt?: unknown }>,
  ownerUid: string,
  count: number,
) => {
  for (let i = 0; i < count; i += 1) {
    subscriptions.set(`${ownerUid}-${i}`, {
      ownerUid,
      updatedAt: { toMillis: () => 1000 + i },
    });
  }
};

it("10 件ある利用者の新規登録は、最も古い 1 件を削除して保存する", async () => {
  const { db, where, select, limit, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  seed(subscriptions, "other", 10);
  await expect(
    saveNotificationSubscription(db, "owner", token, routines),
  ).resolves.toBe(true);
  expect(where).toHaveBeenCalledWith("ownerUid", "==", "owner");
  expect(select).toHaveBeenCalledWith("updatedAt");
  expect(limit).toHaveBeenCalledWith(109);
  expect(remove.mock.calls).toEqual([[{ id: "owner-0" }]]);
  expect(subscriptions.has(tokenHash)).toBe(true);
  expect(subscriptions.size).toBe(20);
});

it("自分の既存ドキュメントの更新では問い合わせも削除もしない", async () => {
  const { db, where, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  subscriptions.set(tokenHash, { ownerUid: "owner" });
  await saveNotificationSubscription(db, "owner", token, routines);
  expect(where).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("所有者が違う登録は拒否し、何も削除しない", async () => {
  const { db, where, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  subscriptions.set(tokenHash, { ownerUid: "someone" });
  await expect(
    saveNotificationSubscription(db, "owner", token, routines),
  ).resolves.toBe(false);
  expect(where).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("読み取りをすべて終えてから削除と書き込みをする", async () => {
  const { db, get, set, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  await saveNotificationSubscription(db, "owner", token, routines);
  const lastRead = Math.max(...get.mock.invocationCallOrder);
  expect(lastRead).toBeLessThan(remove.mock.invocationCallOrder[0]);
  expect(lastRead).toBeLessThan(set.mock.invocationCallOrder[0]);
});
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npm test -- firebase-functions/src/sync-helpers`
Expected: FAIL

- [ ] **Step 3: 実装する**

`eviction.ts`:

```ts
/** 利用者ごとに残す端末登録の上限 */
export const MAX_SUBSCRIPTIONS_PER_OWNER = 10;
/** 1 回の登録で削除する件数の上限。大量にある利用者は登録のたびに減っていく */
export const MAX_EVICTIONS_PER_REQUEST = 100;

export type SubscriptionAge<T> = { ref: T; updatedAt: unknown };

const millisOf = (value: unknown): number => {
  const toMillis = (value as { toMillis?: unknown } | null | undefined)
    ?.toMillis;
  // 時刻の無い登録は、最も古いものとして先に削除する
  return typeof toMillis === "function"
    ? (value as { toMillis: () => number }).toMillis()
    : 0;
};

/** 1 件を新しく足しても上限に収まるように、削除する登録を古い順に選ぶ */
export const selectSubscriptionsToEvict = <T>(
  existing: SubscriptionAge<T>[],
): T[] => {
  const excess = existing.length - (MAX_SUBSCRIPTIONS_PER_OWNER - 1);
  if (excess <= 0) return [];
  return [...existing]
    .sort((a, b) => millisOf(a.updatedAt) - millisOf(b.updatedAt))
    .slice(0, Math.min(excess, MAX_EVICTIONS_PER_REQUEST))
    .map(({ ref }) => ref);
};
```

`storage.ts`: import を足し、トランザクションを次にする。

```ts
const collection = db.collection(NOTIFICATION_SUBSCRIPTIONS_COLLECTION);
const ref = collection.doc(key);
const notificationSlots = buildNotificationSlots(routines);
return db.runTransaction(async (tx) => {
  const existing = await tx.get(ref);
  if (existing.exists && existing.data()?.ownerUid !== ownerUid) return false;

  // 件数が増えるのは新規作成のときだけ。読み取りは書き込みより先に済ませる
  if (!existing.exists) {
    const owned = await tx.get(
      collection
        .where("ownerUid", "==", ownerUid)
        .select("updatedAt")
        .limit(MAX_SUBSCRIPTIONS_PER_OWNER - 1 + MAX_EVICTIONS_PER_REQUEST),
    );
    selectSubscriptionsToEvict(
      owned.docs.map((doc) => ({
        ref: doc.ref,
        updatedAt: doc.data().updatedAt,
      })),
    ).forEach((oldRef) => tx.delete(oldRef));
  }

  tx.set(ref, {/* 現行のまま */});
  return true;
});
```

`firebase-functions/README.md` の `syncRoutines` の説明（4 節の箇条書き）の末尾と、`docs/04-reference/features.md` の通知の節に追記する: 「利用者ごとの端末登録は 10 件まで。超える新規登録では、更新が最も古い登録を削除する。」

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test && npm run lint && npm run typecheck && (cd firebase-functions && npm run build) && npm run build`
Expected: すべて成功

---

## PR 本文への引き継ぎ（`/pr-ja`）

- デプロイは `firebase deploy --only functions:syncRoutines`。ルールとインデックスの変更は無い。
