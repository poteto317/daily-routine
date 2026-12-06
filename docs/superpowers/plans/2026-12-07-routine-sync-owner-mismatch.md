# ルーティン通知の同期で、端末登録の持ち主が食い違ったときの残りの経路のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 端末登録の持ち主が食い違った後の取り直し・削除・利用者の変化・送り直しの結果と、同期の例外・順序を、条件ごとにテストで固定する。

**Architecture:** 本番のコードは変えない。`routineHelpers.sync.test.ts` の末尾に新しい `describe` を足し、`getFCMToken`・`deleteFCMToken`・`fetch` の偽物の戻り値と、その中での利用者の切り替えで経路を作る。

**Tech Stack:** TypeScript、Jest 30（jsdom）

設計書: `docs/superpowers/specs/2026-12-07-routine-sync-owner-mismatch-design.md`

## ファイル

- 変更: `src/features/routine/__tests__/routineHelpers.sync.test.ts`（設計書のケース 1〜12。12 は PR レビューで足した。`it.each` 5 つ（各 2 件）と `it` 5 つで 15 件（実装時点。SRP の確認で `describe` を 2 つに分け、ローカルレビューで 4 件を足して 19 件、PR レビューでケース 12 の 2 件を足して 21 件。`it.each` 4 つが各 3 件、2 つが各 2 件、`it` 5 つ））

本番のコード（`helpersSync.ts`・`notificationSyncTransport.ts`）と `routineHelpers.test.setup.ts` は変えない。

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl45`

気をつける知見: L-059、L-167・L-187、L-175、L-616（設計書の「関係する知見」）。

---

### Task 1: 食い違いの後の経路と、同期の例外・順序のテストを足す

**Files:**

- Modify: `src/features/routine/__tests__/routineHelpers.sync.test.ts`

- [x] **Step 1: ファイルの末尾（`describe("syncRoutinesToFirebase の失敗経路と応答の検証")` の閉じ括弧の後）に足す**

`deleteFCMToken` は既に import されている。`getFCMToken` の型は `Promise<string>` なので、`null` を返すケース 5 は `null as unknown as string` で渡す（本番の 53 行目の `!replacement` は、実装が `null` を返す場合に備えた守り）。

```ts
describe("所有者不一致の後の再登録と同期の順序", () => {
  const originalFetch = global.fetch;
  const mockDeleteFCMToken = jest.mocked(deleteFCMToken);
  let mockFetch: jest.Mock;

  const ownerMismatch = () => ({
    ok: false,
    status: 403,
    json: async () => ({ code: "subscription-owner-mismatch" }),
  });
  const succeeded = () => ({
    ok: true,
    json: async () => ({ success: true }),
  });
  const switchSession = (uid: string) => {
    mockAuth.currentUser = makeAuthUser(uid);
    setCurrentUserId(uid);
  };
  const sync = () => syncRoutinesToFirebase([baseRoutine], "https://test.com");
  const sentToken = (index: number) =>
    JSON.parse(mockFetch.mock.calls[index][1].body).token;
  const sessionChanges = ["new-owner", "routine-owner"];

  beforeEach(() => {
    setupRoutineHelpersDefaults();
    mockHasNotificationPermission.mockReturnValue(true);
    // clearAllMocks は Once で積んだ値を残すので、前のテストの使い残しを捨てる
    mockGetFCMToken.mockReset();
    mockGetFCMToken.mockResolvedValue("old-device");
    mockDeleteFCMToken.mockReset();
    mockDeleteFCMToken.mockResolvedValue(true);
    mockFetch = jest.fn().mockImplementation(async () => ownerMismatch());
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(sessionChanges)(
    "食い違いの応答を待つ間に利用者が変わったら取り直さない（%s）",
    async (nextUid) => {
      mockFetch.mockImplementationOnce(async () => {
        switchSession(nextUid);
        return ownerMismatch();
      });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(1);
      expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    },
  );

  it.each(sessionChanges)(
    "トークンの取り直しを待つ間に利用者が変わったら削除も再送もしない（%s）",
    async (nextUid) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockImplementationOnce(async () => {
          switchSession(nextUid);
          return "old-device";
        });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
      expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    },
  );

  it("端末登録の削除に失敗したら再送しない", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");
    mockFetch
      .mockImplementationOnce(async () => ownerMismatch())
      .mockImplementationOnce(async () => succeeded());
    mockDeleteFCMToken.mockResolvedValueOnce(false);

    await expect(sync()).resolves.toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
    expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
  });

  it.each(sessionChanges)(
    "端末登録の削除を待つ間に利用者が変わったら取り直さない（%s）",
    async (nextUid) => {
      mockDeleteFCMToken.mockImplementationOnce(async () => {
        switchSession(nextUid);
        return true;
      });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["空", null as unknown as string],
    ["元と同じ", "old-device"],
  ])(
    "削除の後に取り直したトークンが%sなら再送しない",
    async (_label, token) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce(token);

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(3);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
    },
  );

  it.each(sessionChanges)(
    "削除の後の取り直しを待つ間に利用者が変わったら再送しない（%s）",
    async (nextUid) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce("old-device")
        .mockImplementationOnce(async () => {
          switchSession(nextUid);
          return "new-device";
        });
      mockFetch
        .mockImplementationOnce(async () => ownerMismatch())
        .mockImplementationOnce(async () => succeeded());

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(3);
    },
  );

  it("取り直したトークンが元と違えば削除せずに送り直す", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");
    mockFetch
      .mockImplementationOnce(async () => ownerMismatch())
      .mockImplementationOnce(async () => succeeded());

    await expect(sync()).resolves.toBe(true);
    expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(sentToken(1)).toBe("new-device");
  });

  it("送り直しも食い違いなら成功にせず、3 回目は送らない", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");

    await expect(sync()).resolves.toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(sentToken(1)).toBe("new-device");
    expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
  });

  it("宛先の URL が読めなければ例外を投げずに false を返す", async () => {
    await expect(
      syncRoutinesToFirebase([baseRoutine], "not a url"),
    ).resolves.toBe(false);
    expect(mockGetFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("続けて呼んだ同期は前の送信が終わってから呼んだ順に送る", async () => {
    let completeFirst: () => void = () => undefined;
    mockFetch
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            completeFirst = () => resolve(succeeded());
          }),
      )
      .mockImplementationOnce(async () => succeeded());
    const secondRoutine = { ...baseRoutine, id: "2" };

    const first = syncRoutinesToFirebase([baseRoutine], "https://test.com");
    const second = syncRoutinesToFirebase([secondRoutine], "https://test.com");
    try {
      // 2 回目の送信は getFCMToken・getIdToken の待ちの後なので、待ちを流してから数える
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(1);
    } finally {
      // 途中で落ちても 1 回目を終え、モジュールの syncQueue が後ろのテストを止めないようにする
      completeFirst();
    }

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(
      mockFetch.mock.calls.map(
        ([, init]) => JSON.parse(init.body).routines[0].id,
      ),
    ).toEqual([baseRoutine.id, secondRoutine.id]);
  });
});
```

- [x] **Step 2: 実行して全件の PASS を確かめる**

Run: `npx jest src/features/routine/__tests__/routineHelpers.sync.test.ts`
Expected: 36 件 PASS（既存の 21 件と足した 15 件。実装時点。ローカルレビューの後は 40 件、PR レビューの後は 42 件）。

- [x] **Step 3: カバレッジを確かめる**

Run: `npx jest src/features/routine/__tests__/routineHelpers.sync.test.ts --coverage --collectCoverageFrom='src/features/routine/helpersSync.ts'`
Expected: `helpersSync.ts` の Stmts・Branch・Lines が 100%（未実行の行が無い）。

- [x] **Step 4: 変異を入れて、狙ったケースだけが落ちることを確かめる**

設計書の「テスト」の変異 11 種（実装時点。12〜14 種目はローカルレビューで、15・16 種目は PR レビューで足した）を 1 つずつ入れる。手順は毎回同じ。

1. `mkdir -p /private/tmp/claude-501/s/323146816349/scratchpad/impl45 && cp src/features/routine/helpersSync.ts /private/tmp/claude-501/s/323146816349/scratchpad/impl45/helpersSync.ts.orig`（最初の 1 回だけ）
2. 行番号を指定して書き換える。`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N' src/features/routine/helpersSync.ts` のように `if $. == N` で行を限る。元の文字列は `(`・`)`・`||` を含むので `\Q…\E` で囲む（囲まないと `||` が空の選択肢になり、何も変わらないまま終わる）（例: 変異 1 は `perl -i -ne 'print unless $. == 45' src/features/routine/helpersSync.ts`。同じ式は 45・48 行目などにもあるので、行番号を付けずに置き換えない）。
3. `diff /private/tmp/claude-501/s/323146816349/scratchpad/impl45/helpersSync.ts.orig src/features/routine/helpersSync.ts` で狙いの行だけが変わったことを確かめる。
4. Step 2 のコマンドを実行し、落ちたテストの名前と落ちた `expect` が設計書の狙いどおりかを確かめる。
5. `cp /private/tmp/claude-501/s/323146816349/scratchpad/impl45/helpersSync.ts.orig src/features/routine/helpersSync.ts` で書き戻し、`cmp` で一致を確かめる。

全部終わったら Step 2 をもう一度実行し、36 件（実装時点。ローカルレビューの後は 40 件、PR レビューの後は 42 件）の PASS を確かめる。結果は変異ごとに、変わった行番号、落ちたテスト、落ちた理由の表にして、このプランの末尾の「実装の結果」に書く。

- [x] **Step 5: 書式と検証を通す**

Run: `npx prettier --write src/features/routine/__tests__/routineHelpers.sync.test.ts && npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl45/verify.txt 2>&1; echo "exit=$?"`
Expected: `exit=0`。`git status --short` で、変わったのはテストファイルと設計書・このプランだけ。コミットはしない（`/commit-ja` で行う）。

## 実装の結果

（実装時点の記録。後の変更と、変更の後に確かめ直した結果は「実装の後に変わった点」を参照。）

- 件数: `routineHelpers.sync.test.ts` は 36 件すべて PASS した（既存の 21 件と、足した 15 件）。
- カバレッジ: `helpersSync.ts` は Stmts・Branch・Funcs・Lines がすべて 100% で、未実行の行は無かった。
- 変異: 11 種とも狙ったテストだけが落ちた。どの変異も `diff` で狙いの 1 行だけが変わったことを確かめ、書き戻した後は `cmp` で元と一致した。最後に `helpersSync.ts` が元と一致すること（`cmp` と `git diff` が空）と、36 件の PASS を確かめた。

| 変異                                                                   | 変わった行 | 落ちたテスト                                                                       | 落ちた理由                                                                              |
| ---------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1. 確認を消す                                                          | 45         | 食い違いの応答を待つ間に利用者が変わったら取り直さない（new-owner・routine-owner） | `getFCMToken` が 1 回のはずが 2 回になった                                              |
| 2. 確認を消す                                                          | 48         | トークンの取り直しを待つ間に利用者が変わったら削除も再送もしない（2 件）           | `deleteFCMToken` が呼ばれないはずが 1 回呼ばれた                                        |
| 3. `replacement === token` を `true` に                                | 49         | 取り直したトークンが元と違えば削除せずに送り直す                                   | 結果が `true` のはずが `false` になった（削除へ進み、3 回目の `old-device` で止まった） |
| 4. 削除の結果を無視する                                                | 50         | 端末登録の削除に失敗したら再送しない                                               | 結果が `false` のはずが `true` になった（送り直した）                                   |
| 5. `\|\| !isCurrentOwner(auth, owner)` を消す                          | 50         | 端末登録の削除を待つ間に利用者が変わったら取り直さない（2 件）                     | `getFCMToken` が 2 回のはずが 3 回になった                                              |
| 6. `!replacement \|\|` を消す                                          | 53         | 削除の後に取り直したトークンが空なら再送しない                                     | `fetch` が 1 回のはずが 2 回になった                                                    |
| 7. `replacement === token \|\|` を消す                                 | 53         | 削除の後に取り直したトークンが元と同じなら再送しない                               | `fetch` が 1 回のはずが 2 回になった                                                    |
| 8. `\|\| !isCurrentOwner(auth, owner)` を消す                          | 53         | 削除の後の取り直しを待つ間に利用者が変わったら再送しない（2 件）                   | 結果が `false` のはずが `true` になった（別の利用者のときに送った）                     |
| 9. `=== true` を消す                                                   | 63         | 送り直しも食い違いなら成功にせず、3 回目は送らない                                 | 結果が `false` のはずが `"owner-mismatch"` になった                                     |
| 10. `syncQueue = syncQueue` を `syncQueue = Promise.resolve(false)` に | 85         | 続けて呼んだ同期は前の送信が終わってから呼んだ順に送る                             | 待ちを流した後の `fetch` が 1 回のはずが 2 回になった                                   |
| 11. `return false;` を `throw new Error("sync failed");` に            | 90         | 宛先の URL が読めなければ例外を投げずに false を返す                               | `resolves` のはずが reject になった                                                     |

- verify: `npm run verify` は exit=0 で終わった。Jest は 1363 スイート・7408 件がすべて PASS した。
- 予定との違い: 無かった。Step 1 のコードはプランのものをそのまま使い、prettier をかけても変わらなかった。

## 実装の後に変わった点

- SRP の確認の第 1 周で、1 つの `describe` に再登録の経路・宛先の例外・送信の順序の 3 つの関心が入り、`fetch` の既定（403 の食い違い）が再登録の経路だけの前提なのにケース 10・11 も同じ `beforeEach` に従っていると分かった。`ownerMismatch`・`succeeded` を `describe` の外に移し（ローカルレビューの第 2 周で、見つけやすいようファイルの冒頭の `mockHasNotificationPermission` の直後へさらに移した）、`describe("所有者不一致の後の再登録")`（ケース 1〜9、13 件）と、`fetch` の既定が成功の `describe("同期の宛先の例外と送信の順序")`（ケース 10・11、2 件）に分けた。ケース 11 は既定が成功になったので、2 回目の `fetch` を積む行を消した。上の Step 1 のコードは実装時点のもの。分けた後も 36 件の PASS、tsc・eslint の通過、変異 11 種がそれぞれ狙いのテストだけを落とすこと（変異 10・11 は新しい `describe` のテスト）を確かめ、`helpersSync.ts` は `git diff` が空であることを確かめた。
- ローカルレビューの第 1 周で、利用者の変わり方に「アプリの UID だけ」を足し（`it.each` 4 つが各 3 件）、ケース 8 で送り直しの宛先・ヘッダー・本文を確かめ、ケース 7 で `deleteFCMToken` の回数を確かめるようにした。件数は 40 件（既存の 21 件と足した 19 件）。変異 12〜14 は設計書の「実装の後に変わった点」を参照。
- PR レビューの第 1 周で、削除と削除の後の取り直しが例外になるケースの `it.each`（2 件）を足した。件数は 42 件（既存の 21 件と足した 21 件）。変異 15・16 は設計書の「実装の後に変わった点」を参照。
