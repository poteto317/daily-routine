# 管理画面での管理者権限の付与のテスト 設計書

かんばんカード: https://scrum-board-ajs5phscdq-an.a.run.app/items/42?project=8

## 背景

`src/features/account-admin/accountServiceMutations.ts` の `updateAccountRecord` は、`isAdmin` が `true` のとき `accountAdminGrants/{uid}` に空のドキュメントを `batch.set` で書き込み、管理者権限を付与する（50〜51 行目）。`false` のときは同じドキュメントを `batch.delete` で消して剥奪する（52〜53 行目）。`accounts/{uid}` には `isAdmin` を書かず、権限の有無は `accountAdminGrants` だけで表す（作成の `createAccountRecord` でも `accounts` の `isAdmin` は常に `false`）。

権限の書き込みについて、既存のテスト（`src/features/account-admin/__tests__/accountService.mutations.test.ts`）が確かめているのは、剥奪・表示名だけの変更・作成時の付与だけ。更新での付与の行は一度も実行されていない。付与（認可）が壊れても、テストで気づけない。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。既存のテストの道具（`accountService.test.setup.ts` の `setupAccountServiceMocks`・`mockBatch`・`mockWriteBatch`）をそのまま使う。`doc` のモックはパスを `{ path: "accountAdminGrants/u1" }` の形で返すので、書き込み先はパスで確かめられる。
2. **付与の書き込みを、書き込み先・値・回数まで確かめる。** `batch.set` が `accountAdminGrants/u1` に `{}` で 1 回だけ呼ばれること（`toHaveBeenCalledTimes(1)` と `toHaveBeenCalledWith`）。`batch.delete` は呼ばれないこと。
3. **`accounts/u1` の更新に `isAdmin` を含めないことを、回数と値の全体の一致で確かめる。** `batch.update` が 1 回だけ呼ばれ（別の update で `isAdmin` を書く誤りを捕まえる）、その第 2 引数を `{ updatedAt: expect.any(String) }`（表示名もあるケースは `displayName` を足す）と完全に一致させる。`expect.objectContaining` だと、`isAdmin` が紛れ込んでも通ってしまうため。
4. **同じ batch で 1 回だけ commit することを確かめる。** `writeBatch` が 1 回だけ呼ばれ、`commit` が 1 回だけ呼ばれ、`update` と付与の `set` がどちらも `commit` より前に呼ばれること（`mock.invocationCallOrder` で比べる。両方のケースで確かめる）。`mockWriteBatch` はいつも同じ `mockBatch` を返すので、batch が 2 つに分かれる誤りは `writeBatch` の回数で捕まえる。

## 代替と選ばなかった理由

- **`it.each` で付与と剥奪をまとめる。** 確かめる中身（`set` か `delete` か、値）が違い、表にすると読みにくい。付与の 2 件を `describe` にまとめて足すだけにする。
- **既存の剥奪のテストを強める。** このカードの範囲（付与の行の未実行）の外なので扱わない。剥奪のテストは `delete` の呼び出しと `commit` の回数しか見ないので、剥奪の枝で `set` も呼ぶ、`update` に `isAdmin: false` を混ぜる、batch を分ける、といった誤りは落ちない。付与と守りの強さをそろえるのは別のカードの候補にする。
- **作成・削除・剥奪・表示名だけの更新でも、`commit` の失敗が呼び出し元へ伝わることを確かめる。** どれも main からある同じ穴だが、このカードは付与の経路だけを扱う。別のカードの候補にする。
- **ルールのエミュレータのテスト（`tools/firestore/account-admin.rules.test.mjs`）に、更新の batch（`accounts` の update と付与の set を一緒に commit する）が通ることを足す。** 今のルールのテストは、付与の単独の書き込み・作成の batch・削除の batch は通しているが、更新の batch は通していない。カードの完了条件は `accountServiceMutations.ts:51` の実行で、ルールのテストまでは求めていない。また、ルールのテストは `npm run verify` に入っておらず、`docs/01-getting-started/SETUP_CHECKLIST.md` で手で流すものになっている。範囲が広がるので、別のカードの候補にする。

## 確かめるケース

`accountService.mutations.test.ts` の `describe("accountService mutations")` の中に `describe("更新での管理者権限の付与")` を足す。

1. `updateAccountRecord("u1", { isAdmin: true })` で、
   - `batch.set` が `accountAdminGrants/u1` に `{}` で 1 回だけ呼ばれる。
   - `batch.delete` は呼ばれない。
   - `batch.update` は 1 回だけで、`accounts/u1` に `{ updatedAt: expect.any(String) }` だけで呼ばれる（`isAdmin` を含めない）。
   - `writeBatch` と `commit` はそれぞれ 1 回。`update` と `set` は `commit` より前。
2. `updateAccountRecord("u1", { displayName: "x", isAdmin: true })` で、
   - `batch.update` が 1 回だけで、`accounts/u1` に `{ updatedAt: expect.any(String), displayName: "x" }` で呼ばれる。
   - `batch.set` が `accountAdminGrants/u1` に `{}` で 1 回だけ呼ばれる。
   - `batch.delete` は呼ばれない。
   - `writeBatch` と `commit` はそれぞれ 1 回で、`update` と `set` は `commit` より前（同じ batch で 1 回だけ commit する）。
3. `commit` が失敗する（`mockBatch.commit.mockRejectedValueOnce(failure)`）とき、`updateAccountRecord("u1", { isAdmin: true })` が同じ失敗のオブジェクトで reject する（`rejects.toBe`）。呼び出し側（管理画面の更新の操作）は reject されたときだけ失敗を表示するので、commit を待たない誤りがあると、付与がルールで拒まれても成功したように見える（L-001）。PR レビューで足した。

## テスト

- `TZ=Asia/Tokyo npx jest src/features/account-admin/__tests__/accountService.mutations.test.ts`
- 変異の確認（手順はこの節の最後に書く）:
  - 付与の `batch.set` の行を消す → ケース 1・2
  - 付与の値を `{ isAdmin: true }` にする → ケース 1・2
  - 付与の書き込み先を `getAccountDocRef(uid)` にする → ケース 1・2
  - 付与を `batch.delete(getAccountAdminGrantRef(uid))` にする → ケース 1・2
  - `updateData.isAdmin = input.isAdmin;` を足す → ケース 1・2
  - 付与を別の `writeBatch(...)` で書き込み、`commit` する → ケース 1・2（`writeBatch`・`commit` の回数）
  - 付与の `batch.set` を `await batch.commit()` の後へ動かす → ケース 1・2（呼ぶ順）
  - `batch.update(getAccountDocRef(uid), { isAdmin: true })` を別の行で足す → ケース 1・2（`update` の回数）
  - `await batch.commit()` を `void batch.commit()` にする → ケース 3（未処理の reject `Error: permission-denied` でファイル全体が落ちる）
  - `batch.update` を `await batch.commit()` の後へ動かす → ケース 1・2（`update` が `commit` より前であることの確認だけが捕まえる）
- 完了条件の確認: `TZ=Asia/Tokyo npx jest src/features/account-admin/__tests__/accountService.mutations.test.ts --coverage --collectCoverageFrom=src/features/account-admin/accountServiceMutations.ts` で、51 行目が Uncovered Line に出ないことを確かめる。
- 全体の検証: `npm run verify`。

変異の確認の手順: 本番のコードを scratch に控え、控えた直後にファイル全体が通ることを確かめる。変異を 1 つずつ入れ、狙ったケースが落ちることを、ファイル全体と `-t` の単独実行で、失敗のメッセージまで確かめる。終わるたびに控えから書き戻し、`cmp` で一致とファイル全体の PASS を確かめる。git checkout・stash は使わない。

## 影響範囲

テストだけ。本番の振る舞いは変わらない。

足すテストは `writeBatch` をモックしているので、固定するのはクライアントが組み立てる書き込みの形（書き込み先・値・回数・同じ batch・順）まで。`firestore.rules` がこの更新の batch を通すこと（`accounts` の update は `displayName`・`updatedAt` だけ、付与は管理者が空のドキュメントで書く）は確かめない（L-059）。テストが固定する形はルールの条件と食い違わない（付与の値 `{}`、`accounts` の更新に `isAdmin` を含めない）。

## 関係する知見

- L-175: 変異の確認で、変異が入ったこと・基準が通ること・落ちた理由を確かめる。
- L-179: 行を実行するだけでなく、書き込み先・値・回数・順を固定する。
- L-059: モックした `writeBatch` のテストでは、`firestore.rules` が更新の batch を通すことは確かめられない（ルールのテストは別のカードの候補）。
- L-711: 更新の値に余計なキー（`isAdmin`）が紛れないことを、値の全体の一致で確かめる（`objectContaining` では紛れても通る）。
- L-001: 操作の失敗が呼び出し元へ伝わることを確かめる。commit を待たないと、付与がルールで拒まれても成功したように見える（ケース 3）。
- L-203: レビューでケースや変異を変えたら、この設計書とプランも同じ差分で直す。
