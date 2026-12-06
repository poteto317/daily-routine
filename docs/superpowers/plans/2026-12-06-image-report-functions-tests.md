# 画像付き不具合報告の Functions の入口のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `imageReportFunctions.ts` の 3 つの入口と `findDueReservations` をテストで固定し、行をすべて実行する。

**Architecture:** テストを 1 ファイル足すだけで、本番のコードは変えない。関数の作り方（`onCall`・`onSchedule`・`onObjectFinalized`）は `{ options, handler }` を返すモックにし、`handler` を直接呼ぶ。`submitBugReportWithImages` は本物の予約・確定の処理を偽の Firestore（`agentApi/__tests__/fakeFirestore.ts`）の上で動かす。回収の 2 つの入口は `imageCleanup` をモックにする。`findDueReservations` は問い合わせを記録する小さな偽物で確かめる。

**Tech Stack:** Jest 30（ts-jest）、`@types/jest` 30、firebase-functions v2、firebase-admin

**設計書:** `docs/superpowers/specs/2026-12-06-image-report-functions-tests-design.md`

**注意する知見:** L-001・L-059・L-169・L-179・L-180・L-643（設計書の「注意する知見」）

## ファイル

- 作る: `firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`
- 本番のコードと `fakeFirestore.ts` は変えない。

## Task 1: 土台と `submitBugReportWithImages` のテスト

**Files:**
- Create: `firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`

- [x] **Step 1: テストファイルを作る（土台と submit の 5 ケース）**

1 行目は必ず `/** @jest-environment node */`（ルートの Jest の既定は jsdom）。

import のうち `type Firestore`・`logger`・`findDueReservations`・`cleanupExpiredBugReportImages`・`cleanupLateBugReportImage` は Task 2 で使う。Task 1 の時点では未使用なので、`lint`（`--max-warnings 0`）と `typecheck:functions`（`noUnusedLocals`）は通らない。Task 1 の検証は jest の実行だけにし、lint と型は Task 3 Step 2 で確かめる。

```ts
/** @jest-environment node */
jest.mock("firebase-functions/v2/https", () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  onCall: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/v2/scheduler", () => ({
  onSchedule: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/v2/storage", () => ({
  onObjectFinalized: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/logger", () => ({ error: jest.fn() }));
jest.mock("firebase-admin/storage", () => ({ getStorage: jest.fn() }));
jest.mock("node:crypto", () => ({
  ...jest.requireActual("node:crypto"),
  randomUUID: jest.fn(() => "report-1"),
}));
jest.mock("../imageCleanup", () => ({
  reclaimExpiredImages: jest.fn(),
  removeLateImage: jest.fn(),
}));

import { getStorage } from "firebase-admin/storage";
import * as logger from "firebase-functions/logger";
import type { Firestore } from "../../../adminSdk";
import { createFakeFirestore } from "../../../agentApi/__tests__/fakeFirestore";
import { BUG_REPORTS_COLLECTION } from "../../constants";
import { MANAGED_REPORT_IMAGES_PREFIX } from "../../imageFormats";
import { reclaimExpiredImages, removeLateImage } from "../imageCleanup";
import {
  cleanupExpiredBugReportImages,
  cleanupLateBugReportImage,
  submitBugReportWithImages,
} from "../imageReportFunctions";
import {
  findDueReservations,
  imageReservationRef,
  imageUsageRefs,
} from "../imageReservations";

type Captured = {
  options: Record<string, unknown>;
  handler: (event: unknown) => Promise<unknown>;
};
/** モックの onCall などが返した設定と処理本体を取り出す */
const capture = (value: unknown) => value as Captured;

const NOW = 1_800_000_000_000;
const REPORT_ID = "report-1";
const UID = "user-1";
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x02, 0x03]);
const meta = {
  appVersion: "1",
  userAgent: "",
  url: "/",
  locale: "ja",
  timezone: "Asia/Tokyo",
  createdAtClient: "2026-12-06T00:00:00.000Z",
};
const data = {
  description: "画像の表示が崩れる",
  meta,
  images: [
    { contentType: "image/png", base64: png.toString("base64") },
    { contentType: "image/jpeg", base64: jpeg.toString("base64") },
  ],
};
const pathOf = (uid: string, file: string) =>
  `${MANAGED_REPORT_IMAGES_PREFIX}/${uid}/${REPORT_ID}/${file}`;

/** file(path).save / delete の呼び出しを、パス付きで 1 か所に記録する偽のバケット */
const createFakeBucket = () => {
  // @types/jest 30 の jest.fn は <戻り値, 引数の組> の 2 つの型引数を取る
  const save = jest.fn<Promise<void>, [string, Buffer, unknown]>();
  const remove = jest.fn<Promise<void>, [string, unknown, unknown]>();
  save.mockResolvedValue(undefined);
  remove.mockResolvedValue(undefined);
  const file = jest.fn((path: string, fileOptions?: unknown) => ({
    save: (bytes: Buffer, options: unknown) => save(path, bytes, options),
    delete: (options: unknown) => remove(path, fileOptions, options),
  }));
  return { file, save, remove };
};

let fakeBucket: ReturnType<typeof createFakeBucket>;
let storageBucket: jest.Mock;

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  fakeBucket = createFakeBucket();
  storageBucket = jest.fn(() => fakeBucket);
  jest.mocked(getStorage).mockReturnValue({
    bucket: storageBucket,
  } as unknown as ReturnType<typeof getStorage>);
  jest.mocked(reclaimExpiredImages).mockReset().mockResolvedValue(undefined);
  jest.mocked(removeLateImage).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  jest.mocked(Date.now).mockRestore();
  jest.clearAllMocks();
});

describe("submitBugReportWithImages", () => {
  const setup = () => {
    const firestore = createFakeFirestore({});
    const fn = capture(submitBugReportWithImages(firestore.db));
    const paths = {
      reservation: imageReservationRef(firestore.db, REPORT_ID).path,
      report: `${BUG_REPORTS_COLLECTION}/${REPORT_ID}`,
    };
    const usagePaths = (uid: string) => {
      const refs = imageUsageRefs(firestore.db, uid);
      return [refs.user.path, refs.global.path];
    };
    return { ...firestore, fn, paths, usagePaths };
  };

  it("東京リージョンで、時間・同時実行・メモリの上限を付けて作る", () => {
    expect(setup().fn.options).toEqual({
      region: "asia-northeast1",
      timeoutSeconds: 180,
      concurrency: 2,
      memory: "512MiB",
    });
  });

  it("未認証なら unauthenticated にし、予約・利用枠・報告を作らず、保存もしない", async () => {
    const { fn, get, paths, usagePaths } = setup();

    await expect(fn.handler({ data })).rejects.toMatchObject({
      code: "unauthenticated",
    });

    expect(get(paths.reservation)).toBeUndefined();
    expect(get(paths.report)).toBeUndefined();
    for (const path of usagePaths(UID)) expect(get(path)).toBeUndefined();
    expect(fakeBucket.save).not.toHaveBeenCalled();
  });

  it.each(["a/b", "x..y"])(
    "UID が %s なら failed-precondition にし、予約・利用枠・報告を作らず、保存もしない",
    async (uid) => {
      const { fn, get, paths, usagePaths } = setup();

      await expect(fn.handler({ auth: { uid }, data })).rejects.toMatchObject({
        code: "failed-precondition",
      });

      expect(get(paths.reservation)).toBeUndefined();
      expect(get(paths.report)).toBeUndefined();
      for (const path of usagePaths(uid)) expect(get(path)).toBeUndefined();
      expect(fakeBucket.save).not.toHaveBeenCalled();
    },
  );

  it("2 枚目の保存が失敗したら、報告を作らず、予約は pending のまま、利用枠は計上されたまま残る", async () => {
    const { fn, get, paths, usagePaths } = setup();
    const error = new Error("storage unavailable");
    fakeBucket.save
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(error);

    await expect(fn.handler({ auth: { uid: UID }, data })).rejects.toBe(error);

    expect(fakeBucket.save.mock.calls.map(([path]) => path)).toEqual([
      pathOf(UID, "0.png"),
      pathOf(UID, "1.jpg"),
    ]);
    expect(get(paths.report)).toBeUndefined();
    expect(get(paths.reservation)).toMatchObject({ status: "pending" });
    const used = { count: 2, bytes: png.length + jpeg.length };
    for (const path of usagePaths(UID)) expect(get(path)).toEqual(used);
  });

  it("予約の順に上書き禁止で保存し、報告を確定して reportId を返す", async () => {
    const { fn, get, paths } = setup();

    await expect(fn.handler({ auth: { uid: UID }, data })).resolves.toEqual({
      reportId: REPORT_ID,
    });

    expect(storageBucket).toHaveBeenCalledWith();
    const options = (contentType: string) => ({
      contentType,
      resumable: false,
      timeout: 30_000,
      preconditionOpts: { ifGenerationMatch: 0 },
    });
    expect(fakeBucket.save.mock.calls).toEqual([
      [pathOf(UID, "0.png"), png, options("image/png")],
      [pathOf(UID, "1.jpg"), jpeg, options("image/jpeg")],
    ]);
    expect(get(paths.report)).toBeDefined();
    expect(get(paths.reservation)).toMatchObject({ status: "submitted" });
  });
});
```

- [x] **Step 2: 実行して通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`
Expected: submit の 6 件（`it.each` の 2 件を含む）が PASS。

`jest.fn` の型引数は `<戻り値, 引数の組>` の 2 つ（`@types/jest` 30。既存の `storageImageStore.test.ts` の `jest.fn<FileLike, [string]>()` と同じ）。`jest.mocked(getStorage).mockReturnValue` などが型エラーになる場合は、`as unknown as` の位置を調整する（テストの意味は変えない）。型は Task 3 Step 2 の `verify:fast`（`typecheck:functions`）で確かめる。

## Task 2: 回収の 2 つの入口と `findDueReservations` のテスト

**Files:**
- Modify: `firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`

- [x] **Step 1: 記録用の偽の Firestore と、残りのケースを足す**

ファイルの末尾に足す。

```ts
/** collection → where → orderBy → limit → get の呼び出しを記録する偽の Firestore */
const createRecordingDb = (ids: string[]) => {
  const calls: unknown[][] = [];
  const result = { docs: ids.map((id) => ({ id })) };
  // 自分自身を返すので、先に型を置く（strict の implicit any を避ける）
  type RecordingQuery = {
    where(...args: unknown[]): RecordingQuery;
    orderBy(...args: unknown[]): RecordingQuery;
    limit(...args: unknown[]): RecordingQuery;
    get(): Promise<typeof result>;
  };
  const query: RecordingQuery = {
    where: (...args: unknown[]) => (calls.push(["where", ...args]), query),
    orderBy: (...args: unknown[]) => (calls.push(["orderBy", ...args]), query),
    limit: (...args: unknown[]) => (calls.push(["limit", ...args]), query),
    get: async () => (calls.push(["get"]), result),
  };
  const db = {
    collection: (name: string) => (calls.push(["collection", name]), query),
  } as unknown as Firestore;
  return { db, calls, result };
};

const dueQuery = [
  ["collection", "bugReportImageReservations"],
  ["where", "cleanupAt", "<=", NOW],
  ["orderBy", "cleanupAt"],
  ["limit", 100],
  ["get"],
];

describe("findDueReservations", () => {
  it("回収時刻を過ぎた予約を、古い順に最大 100 件問い合わせる", async () => {
    const { db, calls, result } = createRecordingDb(["r1"]);

    await expect(findDueReservations(db, NOW)).resolves.toBe(result);

    expect(calls).toEqual(dueQuery);
  });
});

describe("cleanupExpiredBugReportImages", () => {
  it("15 分ごとに東京リージョンで、1 インスタンスだけ動かす", () => {
    const { db } = createRecordingDb([]);
    expect(capture(cleanupExpiredBugReportImages(db)).options).toEqual({
      region: "asia-northeast1",
      schedule: "every 15 minutes",
      timeoutSeconds: 420,
      maxInstances: 1,
    });
  });

  it("1 件目の回収が失敗しても記録して 2 件目を回収する", async () => {
    const { db, calls } = createRecordingDb(["r1", "r2"]);
    const fn = capture(cleanupExpiredBugReportImages(db));
    jest
      .mocked(reclaimExpiredImages)
      .mockRejectedValueOnce(Object.assign(new Error("busy"), { code: "aborted" }));

    await expect(fn.handler({})).resolves.toBeUndefined();

    expect(calls).toEqual(dueQuery);
    expect(storageBucket).toHaveBeenCalledWith();
    expect(jest.mocked(reclaimExpiredImages).mock.calls).toEqual([
      [db, "r1", expect.any(Function), Date.now],
      [db, "r2", expect.any(Function), Date.now],
    ]);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      "Failed to reclaim bug report images",
      { reportId: "r1", code: "aborted" },
    );
  });

  it("渡す削除の関数は、既定のバケットのファイルを、無くてもよい形で消す", async () => {
    const { db } = createRecordingDb(["r1"]);
    await capture(cleanupExpiredBugReportImages(db)).handler({});
    const remove = jest.mocked(reclaimExpiredImages).mock.calls[0][2];

    await remove(pathOf(UID, "0.png"));

    expect(fakeBucket.remove).toHaveBeenCalledWith(
      pathOf(UID, "0.png"),
      undefined,
      { ignoreNotFound: true },
    );
  });
});

describe("cleanupLateBugReportImage", () => {
  const db = { id: "db" } as unknown as Firestore;
  const event = {
    data: {
      bucket: "event-bucket",
      name: pathOf(UID, "0.png"),
      generation: "111",
    },
  };

  it("指定のバケットの書き込み完了で、東京リージョンから再試行付きで動かす", () => {
    expect(capture(cleanupLateBugReportImage(db, "configured-bucket")).options).toEqual({
      region: "asia-northeast1",
      bucket: "configured-bucket",
      retry: true,
    });
  });

  it("イベントのパスと世代を渡し、削除はイベントのバケットで世代を指定して行う", async () => {
    const fn = capture(cleanupLateBugReportImage(db, "configured-bucket"));

    await fn.handler(event);

    expect(removeLateImage).toHaveBeenCalledWith(
      db,
      event.data.name,
      "111",
      expect.any(Function),
    );
    const remove = jest.mocked(removeLateImage).mock.calls[0][3];
    await remove("other/path.png", "222");
    expect(storageBucket).toHaveBeenCalledWith("event-bucket");
    expect(fakeBucket.file).toHaveBeenCalledWith("other/path.png", {
      generation: "222",
    });
    expect(fakeBucket.remove).toHaveBeenCalledWith(
      "other/path.png",
      { generation: "222" },
      { ignoreNotFound: true },
    );
  });

  it("削除の失敗はそのまま外へ伝え、再試行させる", async () => {
    const error = new Error("not yet");
    jest.mocked(removeLateImage).mockRejectedValueOnce(error);

    await expect(
      capture(cleanupLateBugReportImage(db, "configured-bucket")).handler(event),
    ).rejects.toBe(error);
  });
});
```

- [x] **Step 2: 実行して通ることと、行カバレッジを確かめる**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts --coverage --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts' --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/imageReservations.ts'`
Expected: 全件 PASS。`imageReportFunctions.ts` の行が 100%。`imageReservations.ts` の `findDueReservations` の行が実行済み。

- [x] **Step 3: Prettier を当てる**

Run: `npx prettier --write firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`

## Task 3: 変異の確認と全体の検証

**Files:**
- 一時的に変更して元に戻す: `firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts`、`imageReservations.ts`

- [x] **Step 1: 変異ごとに、テストが落ちることを確かめる**

作業ツリーで `git checkout` や `git stash` は使わない（L-180）。最初に対象の 2 ファイルを scratch の一時ディレクトリへ控え、変異ごとに次を行う。

- 変更を 1 つ入れる。
- テストファイル全体を実行して 1 件以上 FAIL することを確かめる。
- その変異で落ちるはずの it を `-t "<テスト名>"` で単独に実行しても FAIL することを確かめる（L-169。とくに変異 2・3 は `mockRejectedValueOnce` に頼るので単独でも確かめる）。
- 控えから書き戻し、`cmp` で控えと一致することを確かめる。

変異の一覧:

1. UID の検査（`if (uid.includes("/") || uid.includes(".."))` の分岐）を外す
2. 回収の `try/catch` を外す（`reclaimExpiredImages` の失敗が外へ出る）
3. `logger.error(...)` を消す
4. `cleanupExpiredBugReportImages` の `delete({ ignoreNotFound: true })` を `delete()` にする
5. `.bucket(data.bucket)` を `.bucket()` にする
6. `.file(path, { generation })` を `.file(path)` にする
7. `findDueReservations` の `limit(100)` を `limit(50)` にする
8. `preconditionOpts: { ifGenerationMatch: 0 }` を外す
9. `cleanupLateBugReportImage` の `.delete({ ignoreNotFound: true })` を `.delete()` にする

Expected: 9 つとも FAIL。通ってしまう変異があれば、テストを直してから次へ進む。最後に `git status` と `git diff --stat -- firebase-functions/src/bugReport/imageIntake/*.ts` で、本番のファイルに変更が残っていないことを確かめる。

- [x] **Step 2: 全体の検証**

Run: `npm run verify:fast`
Expected: すべて成功。

## 実装の後に変わった点

- 単一責任の確認（refactor-srp 第 1 周）で、テストの分け方を直した。
  - describe `findDueReservations` を消し、`cleanupExpiredBugReportImages` の中に「今の時刻で、回収時刻を過ぎた予約を古い順に最大 100 件問い合わせる」を置いた（入口のテストのファイルに、別のファイルの関数の describe を置かない。入口は本物の `findDueReservations` を動かす）。
  - 「1 件目の回収が失敗しても記録して 2 件目を回収する」から、問い合わせの形と既定のバケットの確認を外した。既定のバケットの確認は「渡す削除の関数は…」へ移した。
  - `cleanupLateBugReportImage` の「イベントのパスと世代を渡し、削除は…」を、引数を渡すテストと、削除の関数の中身のテストの 2 つに分けた。`fakeBucket.file` の確認は `fakeBucket.remove` の第 2 引数と重なるので外した。
- 単一責任の確認（refactor-srp 第 2 周）で、名前と確かめる内容を合わせた。回収に渡す引数（db・予約の ID・削除の関数・時刻の関数）を確かめる it を足し、失敗の it は予約の ID の並びだけを比べる形にした。正常の保存と遅れて届いた画像の失敗の it の名前を、確かめている範囲に合わせた。記録用の偽物から、使わなくなった戻り値 `result` を外した（偽のバケットの `file` は、getStorage().bucket() が返すバケットの本体として使うので残す）。
- Task 1・2 のコード例は、refactor-srp の前の形のまま残している。今の形はテストファイルを正とする。
