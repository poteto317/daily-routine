# 不具合報告の画像の予約の境界のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 画像の予約・確定・回収・解放の守り（期限・既存の報告・既存の予約・利用量のレコード・パス・解放の帳尻）が、拒むときに何も書かないことをテストで固定する。

**Architecture:** 本番のコードは変えない。既存の `imageIntake.test.ts` に `describe("image reservation boundaries")` を足し、偽の Firestore に壊れた状態を初期値として入れて確かめる。

**Tech Stack:** TypeScript、Jest 30（`@jest-environment node`）

設計書: `docs/superpowers/specs/2026-12-06-bug-report-image-reservations-design.md`

## ファイル

- 変更: `firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts`（`releaseReservation` の import と、`describe("image reservation boundaries")` の 16 件（実装時点。PR レビューでケース 2-2 の 2 件を足して 18 件）。設計書のケース 1〜10 と 2-2）

本番のコードと偽の Firestore（`agentApi/__tests__/fakeFirestore.ts`）は変えない。設計書で範囲外にした「期限が不正な予約が回収の問い合わせの先頭に残る」件も扱わない。

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl43`

---

### Task 1: 境界のテストを足す

**Files:**

- Modify: `firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts`

- [x] **Step 1: import に `releaseReservation` を足す**

```ts
import {
  claimExpiredReservation,
  imageReservationRef,
  imageUsageRefs,
  releaseReservation,
  reserveImages,
  submitReservedReport,
} from "../imageReservations";
```

- [x] **Step 2: ファイルの末尾に describe を足す**

（実装の後の変更で、下のコードは `retryAt` と時刻の引数付きの `reserveOne` を使う。この 2 つはファイルの先頭で次のように定義する。経緯は「実装の後に変わった点」を参照。PR レビューで足したケース 2-2 の `it.each` も、下のコードに載せた。）

```ts
// pendingEnd に回収の取得で deleting にした予約を、次に回収できる時刻（本番の RETRY_MS は 15 分）
const retryAt = pendingEnd + 15 * 60 * 1000;

const reserveOne = (
  db: ReturnType<typeof createFakeFirestore>["db"],
  at = now,
) =>
  reserveImages(
    db,
    "user",
    "report",
    [{ bytes: png, contentType: "image/png" }],
    at,
  );
```

```ts
describe("image reservation boundaries", () => {
  const paths = (() => {
    const { db } = createFakeFirestore({});
    const { user, global } = imageUsageRefs(db, "user");
    return {
      reservation: imageReservationRef(db, "report").path,
      user: user.path,
      global: global.path,
    };
  })();
  const imagePath = `${MANAGED_REPORT_IMAGES_PREFIX}/user/report/0.png`;
  // 呼ぶたびに新しいオブジェクトを返す。初期値と期待値を別のオブジェクトにして、
  // 本番がその場で書き換えても気づけるようにする
  const reservation = (overrides: Record<string, unknown> = {}) => ({
    uid: "user",
    images: [{ path: imagePath, contentType: "image/png", size: png.length }],
    status: "pending",
    expiresAt: pendingEnd,
    cleanupAt: pendingEnd,
    ...overrides,
  });
  const oneImage = () => ({ count: 1, bytes: png.length });
  const charged = (extra: Record<string, Record<string, unknown>> = {}) =>
    createFakeFirestore({
      [paths.user]: oneImage(),
      [paths.global]: oneImage(),
      ...extra,
    });
  const fields = () => validateImageReport(input).fields;

  it("rejects submitting a pending reservation exactly at its expiry", async () => {
    const { db, get } = charged({ [paths.reservation]: reservation() });

    await expect(
      submitReservedReport(db, "report", fields(), () => pendingEnd),
    ).rejects.toMatchObject({ code: "failed-precondition" });

    expect(get("bugReports/report")).toBeUndefined();
    expect(get(paths.reservation)).toEqual(reservation());
    expect(get(paths.user)).toEqual(oneImage());
    expect(get(paths.global)).toEqual(oneImage());
  });

  it("rejects submitting over an existing report and keeps it", async () => {
    const existing = () => ({ uid: "someone", description: "kept" });
    const { db, get } = charged({
      [paths.reservation]: reservation(),
      "bugReports/report": existing(),
    });

    await expect(
      submitReservedReport(db, "report", fields(), () => pendingEnd - 1),
    ).rejects.toMatchObject({ code: "failed-precondition" });

    expect(get("bugReports/report")).toEqual(existing());
    expect(get(paths.reservation)).toEqual(reservation());
    expect(get(paths.user)).toEqual(oneImage());
    expect(get(paths.global)).toEqual(oneImage());
  });

  it.each(["submitted", "deleting"])(
    "rejects submitting a %s reservation before its expiry",
    async (status) => {
      const { db, get } = charged({
        [paths.reservation]: reservation({ status }),
      });

      await expect(
        submitReservedReport(db, "report", fields(), () => pendingEnd - 1),
      ).rejects.toMatchObject({ code: "failed-precondition" });

      expect(get("bugReports/report")).toBeUndefined();
      expect(get(paths.reservation)).toEqual(reservation({ status }));
      expect(get(paths.user)).toEqual(oneImage());
      expect(get(paths.global)).toEqual(oneImage());
    },
  );

  it("rejects submitting without a reservation", async () => {
    const { db, get } = createFakeFirestore({});

    await expect(
      submitReservedReport(db, "report", fields(), () => pendingEnd - 1),
    ).rejects.toMatchObject({ code: "failed-precondition" });

    expect(get("bugReports/report")).toBeUndefined();
    expect(get(paths.reservation)).toBeUndefined();
    expect(get(paths.user)).toBeUndefined();
    expect(get(paths.global)).toBeUndefined();
  });

  it.each(["x", pendingEnd + 0.5])(
    "rejects submitting a reservation whose expiry is invalid (%s)",
    async (expiresAt) => {
      const { db, get } = charged({
        [paths.reservation]: reservation({ expiresAt }),
      });

      await expect(
        submitReservedReport(db, "report", fields(), () => pendingEnd - 1),
      ).rejects.toMatchObject({ code: "failed-precondition" });

      expect(get("bugReports/report")).toBeUndefined();
      expect(get(paths.reservation)).toEqual(reservation({ expiresAt }));
      expect(get(paths.user)).toEqual(oneImage());
      expect(get(paths.global)).toEqual(oneImage());
    },
  );

  it("rejects a second reservation for the same report without charging twice", async () => {
    const { db, get } = createFakeFirestore({});
    await reserveOne(db);

    // 1 回目と違う時刻で呼び、上書きされたら expiresAt が変わるようにする
    await expect(reserveOne(db, now + 1)).rejects.toThrow(
      "Image reservation already exists",
    );

    expect(get(paths.user)).toEqual(oneImage());
    expect(get(paths.global)).toEqual(oneImage());
    expect(get(paths.reservation)).toEqual(reservation());
  });

  it.each([
    { count: "1", bytes: 0 },
    { count: 0, bytes: "1" },
  ])(
    "rejects reserving when the usage record is invalid (%o)",
    async (usage) => {
      const before = structuredClone(usage);
      const { db, get } = createFakeFirestore({ [paths.user]: usage });

      await expect(reserveOne(db)).rejects.toThrow(
        "Invalid image usage record",
      );

      expect(get(paths.user)).toEqual(before);
      expect(get(paths.global)).toBeUndefined();
      expect(get(paths.reservation)).toBeUndefined();
    },
  );

  it.each([
    // 別の UID は本来の UID と同じ長さにする（長さが違うと、ファイル名の形の確認が
    // 偶然に例外を出し、前方一致の確認を消す誤りを見逃す）
    ["another user", `${MANAGED_REPORT_IMAGES_PREFIX}/evil/report/0.png`],
    ["a nested file", `${MANAGED_REPORT_IMAGES_PREFIX}/user/report/sub/0.png`],
  ])("refuses to delete a reserved image path for %s", async (_label, path) => {
    const images = () => [{ path, contentType: "image/png", size: png.length }];
    const { db, get } = charged({
      [paths.reservation]: reservation({ images: images() }),
    });
    const remove = jest.fn();

    await expect(
      reclaimExpiredImages(db, "report", remove, () => pendingEnd),
    ).rejects.toThrow("Invalid reserved image path");

    expect(remove).not.toHaveBeenCalled();
    expect(get(paths.user)).toEqual(oneImage());
    expect(get(paths.global)).toEqual(oneImage());
    expect(get(paths.reservation)).toEqual(
      reservation({ images: images(), status: "deleting", cleanupAt: retryAt }),
    );
  });

  it.each([
    ["the user count", { count: 0, bytes: png.length }, oneImage()],
    ["the global bytes", oneImage(), { count: 1, bytes: png.length - 1 }],
  ])(
    "keeps the counters and a deleting reservation when %s is below the reserved usage",
    async (_label, user, global) => {
      const before = {
        user: structuredClone(user),
        global: structuredClone(global),
      };
      const { db, get } = createFakeFirestore({
        [paths.user]: user,
        [paths.global]: global,
        [paths.reservation]: reservation(),
      });
      const remove = jest.fn();

      await expect(
        reclaimExpiredImages(db, "report", remove, () => pendingEnd),
      ).rejects.toThrow("Image quota counters are below the reserved usage");

      // 期限切れで消す予定の画像なので、利用量の確認より前に消してよい
      expect(remove).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledWith(imagePath);
      expect(get(paths.user)).toEqual(before.user);
      expect(get(paths.global)).toEqual(before.global);
      expect(get(paths.reservation)).toEqual(
        reservation({ status: "deleting", cleanupAt: retryAt }),
      );
    },
  );

  it.each([
    ["expiresAt", "x"],
    // 文字列の cleanupAt は回収の問い合わせ（cleanupAt <= now）に入らないので、
    // 問い合わせには入り、整数の確認だけが拒む値にする
    ["cleanupAt", pendingEnd - 0.5],
  ])(
    "refuses to reclaim a reservation whose %s is invalid",
    async (field, value) => {
      const { db, get } = charged({
        [paths.reservation]: reservation({ [field]: value }),
      });
      const remove = jest.fn();

      await expect(
        reclaimExpiredImages(db, "report", remove, () => pendingEnd),
      ).rejects.toThrow("Invalid image reservation expiration");

      expect(remove).not.toHaveBeenCalled();
      expect(get(paths.reservation)).toEqual(reservation({ [field]: value }));
      expect(get(paths.user)).toEqual(oneImage());
      expect(get(paths.global)).toEqual(oneImage());
    },
  );

  it.each([
    ["is missing", () => ({}), undefined],
    [
      "is still pending",
      () => ({ [paths.reservation]: reservation() }),
      reservation(),
    ],
  ])(
    "does nothing when releasing a reservation that %s",
    async (_label, extra, expected) => {
      const { db, get } = charged(extra());

      await releaseReservation(db, "report");

      expect(get(paths.reservation)).toEqual(expected);
      expect(get(paths.user)).toEqual(oneImage());
      expect(get(paths.global)).toEqual(oneImage());
    },
  );
});
```

- [x] **Step 3: テストが通ることと、完了条件の行・分岐を通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/imageIntake --coverage --coverageReporters=json --coverageReporters=text --coverageDirectory=/private/tmp/claude-501/s/323146816349/scratchpad/impl43/cov --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/image{Reservations,Cleanup}.ts'`
Expected: すべて PASS（`imageIntake.test.ts` は既存の 15 件と足した 16 件の 31 件。実装時点。ケース 2-2 を足した後は 33 件）。2 つのファイルとも % Lines が 100。`Uncovered Line #s` に出るのは、分岐が残る `imageReservations.ts` の 51 行目だけ。`coverage-final.json` の `b` で 0 の分岐は、`imageReservations.ts` 51 行目の `data?.count`・`data?.bytes` の `?.` の 2 つだけ。

（本番のコードは変えないので、テストは最初から通る。テストが意味を持つことは Task 2 の変異で確かめる。）

- [x] **Step 4: lint・整形・型検査**

Run: `npx eslint --max-warnings 0 firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts && npx prettier --check firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts && npm run typecheck && npm run typecheck:functions`（`firebase-functions` のテストを型検査するのは `typecheck:functions` だけ）
Expected: エラーなし。

---

### Task 2: 変異と全体の検証

- [x] **Step 1: 変異の確認**

`imageReservations.ts` と `imageCleanup.ts` を `impl43/orig/` に控え、控えた直後にテストのファイル全体が PASS することを確かめる。設計書の「テスト」の変異 16 種（実装時点。17 種目はケース 2-2 とともに PR レビューで足した。「実装の後に変わった点」を参照）を 1 つずつ入れる。それぞれ、`cmp` で控えと違うことを確かめてから、ファイル全体の実行と、狙ったケースの `-t` の単独実行で、狙ったケース（と行）が落ち、失敗のメッセージが狙いどおりであることを確かめる。終わるたびに控えから書き戻し、`cmp` で一致とファイル全体の PASS を確かめる。git checkout・stash は使わない。

- [x] **Step 2: 全体の検証**

Run: `npm run verify`
Expected: 終了コード 0（lint・型検査・Jest・本番ビルド）。出力はファイルに保存し、終了コードを `;` でつながずに確かめる。

- [x] **Step 3: 結果を記録する**

この下に「実装の結果」の節を足し、件数、カバレッジ（0 の分岐が 51 行目の 2 つだけであること）、変異ごとの落ちたケースと失敗のメッセージ、verify の件数を書く。ケースや変異を変えた場合は、設計書も同じ差分で直す。

---

## 実装の結果

（実装時点の記録。後の変更と、変更の後に確かめ直した結果は「実装の後に変わった点」を参照。）

- 件数: `imageIntake.test.ts` は 31 件（既存の 15 件と足した 16 件）すべて PASS。`imageIntake` のディレクトリ全体（`imageReportFunctions.test.ts` を含む 2 ファイル）は 46 件 PASS。
- カバレッジ（Task 1 Step 3 のコマンド）: `imageCleanup.ts` は Stmts・Branch・Funcs・Lines がすべて 100%。`imageReservations.ts` は Stmts・Funcs・Lines が 100%、Branch が 97.1%、`Uncovered Line #s` は 51 だけ。`coverage-final.json` の `b` で 0 の分岐は、`imageReservations.ts` 51 行目の 24〜26 列（`data?.count` の `?.`）と 54〜56 列（`data?.bytes` の `?.`）の 2 つだけ。
- lint・整形・型検査（Task 1 Step 4）: eslint・prettier --check・`npm run typecheck`・`npm run typecheck:functions` とも終了コード 0。

### 変異の確認

控えた直後のファイル全体は 31 件 PASS。16 種とも、`cmp` で控えと違うことを確かめてから実行し、書き戻した後は `cmp` で一致し、ファイル全体が 31 件 PASS した。「全体」はファイル全体、「-t」は狙ったケースの単独実行の Tests: 行。17 種目（確定の `value?.status !== "pending"` を `value === undefined` にする。ケース 2-2）は、PR レビューでケースとともに足した。結果は「実装の後に変わった点」を参照。

| #   | 変異                                                                                        | 全体                | -t                             | 落ちたケース                                                                                                    | 失敗のメッセージ                                                                                                     |
| --- | ------------------------------------------------------------------------------------------- | ------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | 確定の `value.expiresAt <= time` を `<`                                                     | 1 failed, 30 passed | 1 failed, 30 skipped           | rejects submitting a pending reservation exactly at its expiry                                                  | Received promise resolved instead of rejected                                                                        |
| 2   | 確定の `existingReport.exists` を消す                                                       | 1 failed, 30 passed | 1 failed, 30 skipped           | rejects submitting over an existing report and keeps it                                                         | Received promise resolved instead of rejected                                                                        |
| 3   | 確定の `value?.status !== "pending"` を `value !== undefined && value.status !== "pending"` | 1 failed, 30 passed | 1 failed, 30 skipped           | rejects submitting without a reservation                                                                        | 期待 `{ code: "failed-precondition" }` に対し `TypeError: Cannot read properties of undefined (reading 'expiresAt')` |
| 4   | 確定の `!isUsageValue(value.expiresAt)` を消す                                              | 2 failed, 29 passed | 2 failed, 29 skipped           | rejects submitting a reservation whose expiry is invalid (x)・(3601000.5)                                       | どちらも Received promise resolved instead of rejected                                                               |
| 5   | `isUsageValue` から `Number.isSafeInteger(value) &&` を消す                                 | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | rejects submitting a reservation whose expiry is invalid (3601000.5)                                            | Received promise resolved instead of rejected                                                                        |
| 6   | 予約の 95 行目（既存の予約の確認）を消す                                                    | 1 failed, 30 passed | 1 failed, 30 skipped           | rejects a second reservation for the same report without charging twice                                         | Received promise resolved instead of rejected（Resolved to value: 予約した画像の参照）                               |
| 7   | `readUsage` の 51〜53 行目を消す                                                            | 2 failed, 29 passed | 2 failed, 29 skipped           | rejects reserving when the usage record is invalid ({ count: '1', bytes: 0 })・({ count: 0, bytes: '1' })       | どちらも Received promise resolved instead of rejected                                                               |
| 8   | `readUsage` から `\|\| !isUsageValue(data?.bytes)` を消す                                   | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | rejects reserving when the usage record is invalid ({ count: 0, bytes: '1' })                                   | Received promise resolved instead of rejected                                                                        |
| 9   | 回収のパスの確認から `!path.startsWith(prefix) \|\|` を消す                                 | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | refuses to delete a reserved image path for another user                                                        | Received promise resolved instead of rejected                                                                        |
| 10  | 回収のパスの確認からファイル名の形の確認を消す                                              | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | refuses to delete a reserved image path for a nested file                                                       | Received promise resolved instead of rejected                                                                        |
| 11  | `subtract` の 66〜68 行目を消す                                                             | 2 failed, 29 passed | 2 failed, 29 skipped           | keeps the counters and a deleting reservation when the user count・the global bytes is below the reserved usage | どちらも Received promise resolved instead of rejected                                                               |
| 12  | `subtract` から `\|\| a.bytes < b.bytes` を消す                                             | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | keeps the counters and a deleting reservation when the global bytes is below the reserved usage                 | Received promise resolved instead of rejected                                                                        |
| 13  | 回収の取得の `!isUsageValue(current.expiresAt)` を消す                                      | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | refuses to reclaim a reservation whose expiresAt is invalid                                                     | Received promise resolved instead of rejected                                                                        |
| 14  | 回収の取得の `!isUsageValue(current.cleanupAt)` を消す                                      | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | refuses to reclaim a reservation whose cleanupAt is invalid                                                     | Received promise resolved instead of rejected                                                                        |
| 15  | 解放の `current?.status !== "deleting"` を `!current`                                       | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | does nothing when releasing a reservation that is still pending                                                 | `toEqual`: 期待は前と同じ `pending` の予約、実際は `undefined`（予約が消された）                                     |
| 16  | 解放の `current?.status` を `current!.status`                                               | 1 failed, 30 passed | 1 failed, 29 skipped, 1 passed | does nothing when releasing a reservation that is missing                                                       | `TypeError: Cannot read properties of undefined (reading 'status')`                                                  |

変異 4 は、設計書で狙った `"x"` の行に加えて `pendingEnd + 0.5` の行も落ちる（確認を消すと、`pendingEnd + 0.5` は確定の時刻より大きいので期限の比較でも拒まれない）。`Number.isSafeInteger` だけを捕まえるのは変異 5 で、こちらは `pendingEnd + 0.5` の行だけが落ちる。

### 全体の検証

`npm run verify` は終了コード 0。Jest は Test Suites: 1363 passed、Tests: 7364 passed。本番ビルドは Compiled successfully。

1 回目の `npm run verify` は、`npm test` の段で Jest が何も出力せずに終了コード 1 で終わった（lint・型検査は通った後）。直後の `npm test -- --runInBand` も同じく出力なしの 1。その後、`npx jest --forceExit --runInBand`（2 回）・`npm test -- --runInBand`・`npm run verify` はすべて 0 で、再現しなかった。原因は特定できていない。

## 実装の後に変わった点

- 単一責任の確認の第 2 周で、`retryAt` をファイルの先頭の定数へ移し、既存のテストの `pendingEnd + 15 * 60 * 1000` も置き換えた。既存の `reserveOne` に時刻の引数（既定は `now`）を足し、2 回目の予約のケースはそれを使う形にした。上の Step 2 のコードもそれに合わせて直し、定義を Step 2 の冒頭に載せた。変更の後、既存の予約の確認（95 行目）を消す変異で 2 回目の予約のケースだけが落ちる（1 failed, 30 passed）ことを確かめ、書き戻して `cmp` の一致と 31 件の PASS を確かめた。
- ローカルレビューの第 1 周で、予約が無いときの確定のケースに、予約と利用量が作られないことの確認を足した。回収で期限が不正なケースの `cleanupAt` の行は、回収の問い合わせに入る `pendingEnd - 0.5` にした（文字列は問い合わせに入らない）。変更の後、変異 14（`!isUsageValue(current.cleanupAt)` を消す）を入れ直し、`cleanupAt is invalid` の行だけが落ちる（1 failed, 30 passed）ことを確かめ、書き戻して `cmp` の一致と 31 件の PASS を確かめた。件数（31 件、ディレクトリ全体で 46 件）とカバレッジ（2 つのファイルとも未実行の文は 0、0 の分岐は 51 行目の 2 つだけ）は変わらない。
- PR レビューの第 1 周で、確定の `value?.status !== "pending"` の条件だけが拒む状態（`status` が `submitted`・`deleting`、期限内、報告なし）のケースを `it.each` で 2 行足した（設計書のケース 2-2、変異 17）。確定の `value?.status !== "pending"` を `value === undefined` にする（126 行目）と、この 2 行だけが落ちる（2 failed, 31 passed。どちらも Received promise resolved instead of rejected）ことを確かめ、書き戻して `cmp` の一致と 33 件の PASS（ディレクトリ全体で 48 件）を確かめた。
