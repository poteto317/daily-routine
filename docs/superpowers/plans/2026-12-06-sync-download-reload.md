# クラウドからのダウンロード後の再読み込みのテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `downloadFromFirestore` の再読み込み（既定は `reload: true`）を、回数・時点のステータス・失敗時に呼ばないことまでテストで固定する。

**Architecture:** 再読み込みを `window.location.reload()` の直接の呼び出しから、既存の `reloadAfterDownload`（`src/hooks/headerSyncReload.ts`）の呼び出しに変える（中身は同じ）。テストではそのモジュールを `jest.mock` で差し替える。

**Tech Stack:** TypeScript、Jest 30、jsdom 26

設計書: `docs/superpowers/specs/2026-12-06-sync-download-reload-design.md`

## ファイル

- 変更: `src/features/sync/sync/download.ts`（再読み込みの呼び方だけ）
- 変更: `src/features/sync/__tests__/sync.download.test.ts`（`describe("ダウンロードの後の再読み込み")` を足す。設計書のケース 1〜7）

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl41`

---

### Task 1: 再読み込みのテストを書き、再読み込みの呼び方を変える

**Files:**

- Modify: `src/features/sync/__tests__/sync.download.test.ts`
- Modify: `src/features/sync/sync/download.ts`

- [x] **Step 1: 失敗するテストを書く**

`sync.download.test.ts` の先頭（`./sync.test.utils` の import の前）に、モックを足す。同じディレクトリで `headerSyncReload` を差し替えている既存のテストと同じ置き方にする。

```ts
jest.mock("@/hooks/headerSyncReload", () => ({
  reloadAfterDownload: jest.fn(),
}));
```

既存の `statusStore` の import の行を置き換え、`reloadAfterDownload` の import を `@/lib/storage/core` の import の直前に足す（このファイルは相対の import を先、`@/` の import を後に並べている。`getSyncStatus`・`mockGetOrCreateUser`・`mockMissingSyncDocument`・`SYNC_TIMEOUT_MS` は既に import している）。

```ts
import { getSyncStatus, setSyncStatus } from "../sync/statusStore";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
```

`describe("sync download")` の最後（閉じ括弧の前）に、入れ子の describe を足す。`beforeEach(setupSyncTestEnvironment)` は外側のものを使う。

```ts
describe("ダウンロードの後の再読み込み", () => {
  // 2 回呼ぶ誤りも捕まえるため、呼ばれたかはすべて回数（0 回を含む）で確かめる
  const mockReload = reloadAfterDownload as jest.MockedFunction<
    typeof reloadAfterDownload
  >;
  const mockRemoteDocument = () =>
    mockExistingSyncDocument({
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    });

  it("引数なしで成功すると、再読み込みを 1 回呼ぶ", async () => {
    mockRemoteDocument();

    await downloadFromFirestore();

    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it("reload を書かない {} で成功すると、再読み込みを 1 回呼ぶ", async () => {
    mockRemoteDocument();

    await downloadFromFirestore({});

    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it("再読み込みを呼ぶ時点で、同期中が解け、前のエラーが消えている", async () => {
    // テストの準備でステータスは既定値（同期中でない・エラーなし）に戻るので、
    // 前もって同期中・前のエラーありにして、時点の確認が偶然に通らないようにする
    setSyncStatus({ isSyncing: true, error: "前のエラー" });
    mockRemoteDocument();
    let statusAtReload: ReturnType<typeof getSyncStatus> | undefined;
    // モックの中で expect すると、失敗が download の catch に捕まって別の失敗に化けるので、控えるだけにする。
    // clearAllMocks は実装を戻さないので、後のテストに残らないよう Once にする
    mockReload.mockImplementationOnce(() => {
      statusAtReload = getSyncStatus();
    });

    await downloadFromFirestore();

    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(statusAtReload).toMatchObject({ isSyncing: false, error: null });
  });

  it("{ reload: false } で成功すると、再読み込みを呼ばない", async () => {
    mockRemoteDocument();

    await downloadFromFirestore({ reload: false });

    expect(mockReload).toHaveBeenCalledTimes(0);
  });

  it("{ reload: true } で成功すると、再読み込みを 1 回呼ぶ", async () => {
    mockRemoteDocument();

    await downloadFromFirestore({ reload: true });

    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it("リモートにデータが無いと、再読み込みを呼ばずに失敗する", async () => {
    mockMissingSyncDocument();

    await expect(downloadFromFirestore()).rejects.toMatchObject({
      code: "download-failed",
    });

    expect(mockReload).toHaveBeenCalledTimes(0);
  });

  it("タイムアウトすると、再読み込みを呼ばずに失敗する", async () => {
    jest.useFakeTimers();
    try {
      mockGetOrCreateUser.mockReturnValue(new Promise(() => {}));

      const promise = downloadFromFirestore();
      jest.advanceTimersByTime(SYNC_TIMEOUT_MS + 100);

      await expect(promise).rejects.toMatchObject({ code: "download-failed" });
      expect(mockReload).toHaveBeenCalledTimes(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
```

（既存のタイムアウトのテストの準備の書き方と食い違う場合は、既存に合わせる。）

- [x] **Step 2: テストが狙いどおりに落ちることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/features/sync/__tests__/sync.download.test.ts -t "ダウンロードの後の再読み込み"`
Expected: ケース 1・2・3・5 が「Expected number of calls: 1 / Received number of calls: 0」で落ちる（本番はまだ `window.location.reload()` を直接呼ぶので、モックは呼ばれない）。ケース 4・6・7 は通る。この時点の本番は `window.location.reload()` を呼ぶので、jsdom の「Not implemented: navigation」の `console.error` が出力に混ざるが、想定どおり。

- [x] **Step 3: 再読み込みの呼び方を変える**

`src/features/sync/sync/download.ts` の import（`@/lib/storage/core` の import の後。このファイルは `@/` の import を相対の import より前に並べている）に足す。

```ts
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
```

```ts
if (shouldReload) {
  reloadAfterDownload();
}
```

- [x] **Step 4: テストが通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/features/sync/__tests__/sync.download.test.ts`
Expected: すべて PASS（既存のテストを含む）。

- [x] **Step 5: lint と型検査**

Run: `npx eslint --max-warnings 0 src/features/sync/sync/download.ts src/features/sync/__tests__/sync.download.test.ts && npm run typecheck`
Expected: エラーなし。

---

### Task 2: 変異・カバレッジ・全体の検証

- [x] **Step 1: 変異の確認**

`download.ts` を `impl41/orig/` に控え、控えた直後にファイル全体が PASS することを確かめる。設計書の「テスト」の変異を 1 つずつ入れる。それぞれ、ファイル全体の実行と、狙ったケースの `-t` の単独実行で、狙ったケースが落ち、失敗のメッセージが狙いどおり（回数・ステータス）であることを確かめる。変異が入ったことは `cmp` で控えと違うことで確かめる。終わるたびに控えから書き戻し、`cmp` で一致を確かめ、ファイル全体が PASS に戻ることを確かめる。git checkout・stash は使わない。

- [x] **Step 2: 完了条件の確認**

Run: `TZ=Asia/Tokyo npx jest src/features/sync/__tests__/sync.download.test.ts --coverage --collectCoverageFrom=src/features/sync/sync/download.ts`
Expected: `download.ts` の Uncovered Line に 81〜83 行目が出ず、Branch が 100%。

- [x] **Step 3: 全体の検証**

Run: `npm run verify`
Expected: lint・型検査・Jest・本番ビルドがすべて通る。

- [x] **Step 4: 結果を記録する**

この節の下に「実装の結果」を足し、変異ごとの落ちたケース、カバレッジの値、verify の件数を書く。設計書のケースや変異を変えた場合は、設計書も同じ差分で直す。

## 実装の結果

- Task 1 Step 2: ケース 1・2・3・5 が「Expected number of calls: 1 / Received number of calls: 0」で落ち、ケース 4・6・7 は通った（`Tests: 4 failed, 14 skipped, 3 passed, 21 total`）。jsdom の「Not implemented: navigation」の `console.error` も想定どおり出た。
- Task 1 Step 4: `Tests: 21 passed, 21 total`。Step 5 の eslint・typecheck・prettier もエラーなし。
- Task 2 Step 1（変異の確認）: 8 種とも、変異が入ったこと（`cmp` で控えと違う）、ファイル全体と狙ったケースの `-t` の単独実行で狙ったケースだけが落ちること、書き戻した後の `cmp` の一致とファイル全体の PASS（21 passed）を確かめた。落ちたケースは設計書の記述と一致した。

| 変異                           | ファイル全体の Tests: | 落ちたケース     | 失敗のメッセージ                                                       |
| ------------------------------ | --------------------- | ---------------- | ---------------------------------------------------------------------- |
| 呼び出しを消す                 | 4 failed, 17 passed   | 1・2・3・5       | 呼び出し回数 期待 1 / 実際 0                                           |
| 既定を `?? false`              | 3 failed, 18 passed   | 1・2・3          | 期待 1 / 実際 0                                                        |
| `if (!shouldReload)`           | 5 failed, 16 passed   | 1・2・3・4・5    | 1・2・3・5 は 期待 1 / 実際 0、4 は 期待 0 / 実際 1                    |
| `if (true)`                    | 1 failed, 20 passed   | 4                | 期待 0 / 実際 1                                                        |
| 2 回呼ぶ                       | 4 failed, 17 passed   | 1・2・3・5       | 期待 1 / 実際 2（ケース 3 も回数で落ちる）                             |
| `setSyncStatus(status)` の前へ | 1 failed, 20 passed   | 3                | `toMatchObject` で `isSyncing` が `true`                               |
| `try` の最初の行へ             | 3 failed, 18 passed   | 3・6・7          | 3 は `isSyncing: true`・`error: "前のエラー"`、6・7 は 期待 0 / 実際 1 |
| `catch` へ移す                 | 6 failed, 15 passed   | 1・2・3・5・6・7 | 1・2・3・5 は 期待 1 / 実際 0、6・7 は 期待 0 / 実際 1                 |

各ケースの `-t` の単独実行は、すべて `1 failed, 20 skipped, 21 total` で、メッセージはファイル全体のときと同じ。

- Task 2 Step 2（カバレッジ）: `download.ts` は Stmts・Branch・Funcs・Lines がすべて 100%、Uncovered Line なし。
- Task 2 Step 3（`npm run verify`）: `Test Suites: 1363 passed, 1363 total`、`Tests: 7345 passed, 7345 total`、本番ビルドは `✓ Compiled successfully`（終了コード 0）。
- 設計書のケース・変異の記述との違い: なし（設計書は変更していない）。
- PR レビュー第 2 周で、足した `reloadAfterDownload` の import を、それぞれのファイルの既存の並び（`download.ts` は `@/` が先、テストは相対が先）に合わせて移した。再読み込みの分岐の行番号（81〜83 行目）は変わらない。
