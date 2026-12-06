# 管理画面での管理者権限の付与のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `updateAccountRecord` の管理者権限の付与（`isAdmin: true`）を、書き込み先・値・回数・同じ batch・順までテストで固定する。

**Architecture:** 本番のコードは変えない。既存のテストのファイルに、既存のテストの道具（`accountService.test.setup.ts`）を使う describe を足す。

**Tech Stack:** TypeScript、Jest 30

設計書: `docs/superpowers/specs/2026-12-06-account-admin-grant-design.md`

## ファイル

- 変更: `src/features/account-admin/__tests__/accountService.mutations.test.ts`（`describe("更新での管理者権限の付与")` を足す。設計書のケース 1・2。PR レビューでケース 3 を足した）

剥奪のテストと、ルールのエミュレータのテスト（`tools/firestore/account-admin.rules.test.mjs`）は触らない。設計書で別のカードの候補にしたので、結果の節に残す。

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl42`

---

### Task 1: 付与のテストを足す

**Files:**

- Modify: `src/features/account-admin/__tests__/accountService.mutations.test.ts`

- [x] **Step 1: テストを足す**

`./accountService.test.setup` の import に `mockWriteBatch` を足す。

```ts
import {
  mockBatch,
  mockRunTransaction,
  mockTransaction,
  mockWriteBatch,
  setupAccountServiceMocks,
} from "./accountService.test.setup";
```

`describe("accountService mutations")` の最後（閉じ括弧の前）に、入れ子の describe を足す。`beforeEach(setupAccountServiceMocks)` は外側のものを使う。

```ts
describe("更新での管理者権限の付与", () => {
  // 同じ batch で、更新と付与を書いてから 1 回だけ commit することを確かめる
  const expectSingleBatchCommittedAfterWrites = () => {
    expect(mockWriteBatch).toHaveBeenCalledTimes(1);
    expect(mockBatch.commit).toHaveBeenCalledTimes(1);
    const commitOrder = mockBatch.commit.mock.invocationCallOrder[0];
    expect(mockBatch.update.mock.invocationCallOrder[0]).toBeLessThan(
      commitOrder,
    );
    expect(mockBatch.set.mock.invocationCallOrder[0]).toBeLessThan(commitOrder);
  };

  it("付与では対象の権限を空のドキュメントで書き、プロフィールには権限を書かない", async () => {
    await updateAccountRecord("u1", { isAdmin: true });

    expect(mockBatch.set).toHaveBeenCalledTimes(1);
    expect(mockBatch.set).toHaveBeenCalledWith(
      { path: "accountAdminGrants/u1" },
      {},
    );
    expect(mockBatch.delete).not.toHaveBeenCalled();
    // プロフィールに isAdmin を書かないことを、update の回数（別の update で書かない）と
    // 値の全体（objectContaining では紛れても通る）で確かめる
    expect(mockBatch.update).toHaveBeenCalledTimes(1);
    expect(mockBatch.update).toHaveBeenCalledWith(
      { path: "accounts/u1" },
      { updatedAt: expect.any(String) },
    );
    expectSingleBatchCommittedAfterWrites();
  });

  it("表示名の変更と付与を同時に指定すると、表示名を更新して権限を書く", async () => {
    await updateAccountRecord("u1", { displayName: "x", isAdmin: true });

    expect(mockBatch.update).toHaveBeenCalledTimes(1);
    expect(mockBatch.update).toHaveBeenCalledWith(
      { path: "accounts/u1" },
      { updatedAt: expect.any(String), displayName: "x" },
    );
    expect(mockBatch.set).toHaveBeenCalledTimes(1);
    expect(mockBatch.set).toHaveBeenCalledWith(
      { path: "accountAdminGrants/u1" },
      {},
    );
    expect(mockBatch.delete).not.toHaveBeenCalled();
    expectSingleBatchCommittedAfterWrites();
  });
});
```

- [x] **Step 2: テストが通ることと、付与の行を通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/features/account-admin/__tests__/accountService.mutations.test.ts --coverage --collectCoverageFrom=src/features/account-admin/accountServiceMutations.ts`
Expected: すべて PASS（既存の 8 件と足した 2 件の 10 件）。`accountServiceMutations.ts` の Uncovered Line に 51 行目が出ない。

（本番のコードは変えないので、テストは最初から通る。テストが意味を持つことは Task 2 の変異で確かめる。）

- [x] **Step 3: lint と型検査**

Run: `npx eslint --max-warnings 0 src/features/account-admin/__tests__/accountService.mutations.test.ts && npx prettier --check src/features/account-admin/__tests__/accountService.mutations.test.ts && npm run typecheck`
Expected: エラーなし。

---

### Task 2: 変異と全体の検証

- [x] **Step 1: 変異の確認**

`src/features/account-admin/accountServiceMutations.ts` を `impl42/orig/` に控え、控えた直後にファイル全体が PASS することを確かめる。設計書の「テスト」の変異 9 種（実装時点。10 種目の `void batch.commit()` はケース 3 とともに PR レビューで足した。「実装の後に変わった点」を参照）を 1 つずつ入れる。それぞれ、変異が入ったことを `cmp` で控えと違うことで確かめ、ファイル全体の実行と、ケース 1・2 の `-t` の単独実行で、狙ったケースが落ち、失敗のメッセージが狙いどおり（書き込み先・値・回数・順）であることを確かめる。終わるたびに控えから書き戻し、`cmp` で一致とファイル全体の PASS を確かめる。git checkout・stash は使わない。

- [x] **Step 2: 全体の検証**

Run: `npm run verify`
Expected: lint・型検査・Jest・本番ビルドがすべて通る。

- [x] **Step 3: 結果を記録する**

この節の下に「実装の結果」を足し、変異ごとの落ちたケースと失敗のメッセージ、カバレッジ、verify の件数を書く。設計書のケースや変異を変えた場合は、設計書も同じ差分で直す。

## 実装の結果

（実装時点の記録。PR レビューの後はケース 3 を足して 11 件。）

### テスト（Task 1）

- `accountService.mutations.test.ts` に `describe("更新での管理者権限の付与")` の 2 件を足した。コードはこのプランの Step 1 と同じ。
- `TZ=Asia/Tokyo npx jest ...accountService.mutations.test.ts --coverage --collectCoverageFrom=...accountServiceMutations.ts`: `Tests: 10 passed, 10 total`。`accountServiceMutations.ts` は Stmts 100%・Branch 93.75%・Funcs 100%・Lines 100%。Uncovered Line は 80 行目だけ（`ensureAccountRecord` の表示名の `||` の枝で、今回の範囲外の既存のもの）。51 行目は出ない。
- eslint（`--max-warnings 0`）・prettier の確認・`npm run typecheck` はエラーなし。

### 変異の確認（Task 2 Step 1）

控えた直後のファイル全体は `Tests: 10 passed, 10 total`。9 種とも、`cmp` で控えと違うことを確かめてから実行し、書き戻した後に `cmp` で一致と `Tests: 10 passed, 10 total` を確かめた。どの変異でも、ファイル全体は `Tests: 2 failed, 8 passed, 10 total`（落ちたのは足した 2 件だけで、既存の 8 件は落ちない）、`-t` の単独実行はケース 1・2 とも `Tests: 1 failed, 9 skipped, 10 total`。落ちた箇所と失敗のメッセージは、ファイル全体と `-t` で同じ（順の数値だけ違う）。

| #   | 変異                                                                    | 落ちたケース | 失敗の箇所とメッセージ                                                                                             |
| --- | ----------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| 1   | 付与の `batch.set` の行を消す                                           | 1・2         | `expect(mockBatch.set).toHaveBeenCalledTimes(1)`: Expected number of calls: 1 / Received number of calls: 0        |
| 2   | 付与の値を `{ isAdmin: true }` にする                                   | 1・2         | `expect(mockBatch.set).toHaveBeenCalledWith(...)`: 第 2 引数が `- Object {}` / `+ Object { "isAdmin": true }`      |
| 3   | 付与の書き込み先を `getAccountDocRef(uid)` にする                       | 1・2         | `expect(mockBatch.set).toHaveBeenCalledWith(...)`: `- "path": "accountAdminGrants/u1"` / `+ "path": "accounts/u1"` |
| 4   | 付与を `batch.delete(getAccountAdminGrantRef(uid))` にする              | 1・2         | `expect(mockBatch.set).toHaveBeenCalledTimes(1)`: Expected 1 / Received 0（`set` の回数で先に落ちる）              |
| 5   | `updateData.isAdmin = input.isAdmin;` を足す                            | 1・2         | `expect(mockBatch.update).toHaveBeenCalledWith(...)`: `+ "isAdmin": true` が紛れたことの差分                       |
| 6   | 付与を別の `writeBatch(...)` で書き込み、`commit` する                  | 1・2         | `expect(mockWriteBatch).toHaveBeenCalledTimes(1)`: Expected 1 / Received 2                                         |
| 7   | 付与の `batch.set` を `await batch.commit()` の後へ動かす               | 1・2         | `expect(mockBatch.set.mock.invocationCallOrder[0]).toBeLessThan(commitOrder)`: 例 Expected: < 6 / Received: 9      |
| 8   | `batch.update(getAccountDocRef(uid), { isAdmin: true })` を別の行で足す | 1・2         | `expect(mockBatch.update).toHaveBeenCalledTimes(1)`: Expected 1 / Received 2                                       |
| 9   | `batch.update` を `await batch.commit()` の後へ動かす                   | 1・2         | `expect(mockBatch.update.mock.invocationCallOrder[0]).toBeLessThan(commitOrder)`: 例 Expected: < 6 / Received: 9   |

実装時点では設計書の記述どおりで、ケース・変異の変更はなかった（PR レビューで足したケース 3 と変異 10 は「実装の後に変わった点」を参照）。

### 全体の検証（Task 2 Step 2）

`npm run verify` は終了コード 0。tailwind の確認・lint・型検査（本体・テスト・functions）・Jest（`Test Suites: 1363 passed, 1363 total` / `Tests: 7347 passed, 7347 total`）・本番ビルド（`✓ Compiled successfully`）がすべて通った。

### 範囲外として残したもの（別のカードの候補）

1. 剥奪のテストを付与と同じ強さにそろえる（`set` を呼ばない、`update` に `isAdmin` を含めない、同じ batch で 1 回だけ commit する、を確かめる）。今の剥奪のテストは `delete` の呼び出しと `commit` の回数しか見ない。
2. ルールのエミュレータのテスト（`tools/firestore/account-admin.rules.test.mjs`）に、更新の batch（`accounts` の update と付与の set を一緒に commit する）が通ることを足す。

## 実装の後に変わった点

- 単一責任の確認の第 1 周で、update の回数の確認を、batch と commit を確かめる補助関数から各テストへ移した（プロフィールに isAdmin を書かない確認は決めたこと 3 に属するため）。変異 8（update を別の行で足す）は各テストの回数の確認で両ケースとも落ちることを確かめた（Received number of calls: 2）。
- 単一責任の確認の第 2 周で、ケース 2 の it 名から、両方のケースが補助関数で確かめている「同じ batch で 1 回だけ commit する」を外し、ケース 1 と対称にした。
- PR レビューの第 1 周で、`commit` の失敗が同じ失敗で reject されることを確かめるケース 3 を足した（`it("付与の commit が失敗すると、同じ失敗で reject する")`）。本番の 55 行目を `void batch.commit();` にすると、未処理の reject `Error: permission-denied` でファイル全体が落ちる（exit=1）ことを確かめ、書き戻して `cmp` で一致と 11 件 PASS を確かめた。
