/** @jest-environment node */
// onCall / onSchedule / onObjectFinalized は、渡された設定と処理本体を { options, handler } としてそのまま返すモックにする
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
import { FieldValue, type Firestore } from "../../../adminSdk";
import { createFakeFirestore } from "../../../agentApi/__tests__/fakeFirestore";
import { BUG_REPORTS_COLLECTION } from "../../constants";
import { MANAGED_REPORT_IMAGES_PREFIX } from "../../imageFormats";
import { reclaimExpiredImages, removeLateImage } from "../imageCleanup";
import {
  cleanupExpiredBugReportImages,
  cleanupLateBugReportImage,
  submitBugReportWithImages,
} from "../imageReportFunctions";
import { imageReservationRef, imageUsageRefs } from "../imageReservations";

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

/**
 * 偽のバケット。file(path, fileOptions) の save は save に (パス, 中身, 保存の設定)、
 * delete は remove に (パス, file の設定, 削除の設定) の形で記録する。
 */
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
  /** 予約・報告に書かれる画像の参照（予約の順） */
  const expectedImages = [
    { path: pathOf(UID, "0.png"), contentType: "image/png", size: png.length },
    {
      path: pathOf(UID, "1.jpg"),
      contentType: "image/jpeg",
      size: jpeg.length,
    },
  ];

  it("東京リージョンで、時間・同時実行・メモリの上限を付けて作る", () => {
    expect(setup().fn.options).toEqual({
      region: "asia-northeast1",
      timeoutSeconds: 180,
      concurrency: 2,
      memory: "512MiB",
      enforceAppCheck: true,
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

  it("匿名サインインなら permission-denied にし、予約・利用枠・報告を作らず、保存もしない", async () => {
    const { fn, get, paths, usagePaths } = setup();

    await expect(
      fn.handler({
        auth: {
          uid: UID,
          token: { firebase: { sign_in_provider: "anonymous" } },
        },
        data,
      }),
    ).rejects.toMatchObject({
      code: "permission-denied",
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

  it("2 枚目の保存が失敗したら、報告を作らず、予約は pending・回収の期限（1 時間後）のまま、利用枠は計上されたまま残る", async () => {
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
    const pendingUntil = NOW + 60 * 60 * 1000;
    expect(get(paths.reservation)).toEqual({
      uid: UID,
      images: expectedImages,
      status: "pending",
      expiresAt: pendingUntil,
      cleanupAt: pendingUntil,
    });
    const used = { count: 2, bytes: png.length + jpeg.length };
    for (const path of usagePaths(UID)) expect(get(path)).toEqual(used);
  });

  it("既定のバケットへ、予約の順に上書き禁止で保存し、報告を確定して reportId を返す", async () => {
    const { fn, get, paths } = setup();

    await expect(fn.handler({ auth: { uid: UID }, data })).resolves.toEqual({
      reportId: REPORT_ID,
    });

    // 既定のバケットは入口で 1 回だけ取り、保存はそれを使う（別のバケットを取らない）
    expect(storageBucket.mock.calls).toEqual([[]]);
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
    const timestamp = FieldValue.serverTimestamp();
    expect(get(paths.report)).toEqual({
      description: data.description,
      title: "",
      stepsToReproduce: "",
      meta,
      uid: UID,
      images: expectedImages,
      status: "pending",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const retainedUntil = NOW + 30 * 24 * 60 * 60 * 1000;
    expect(get(paths.reservation)).toMatchObject({
      status: "submitted",
      expiresAt: retainedUntil,
      cleanupAt: retainedUntil,
    });
  });
});

describe("cleanupExpiredBugReportImages", () => {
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
      orderBy: (...args: unknown[]) => (
        calls.push(["orderBy", ...args]),
        query
      ),
      limit: (...args: unknown[]) => (calls.push(["limit", ...args]), query),
      get: async () => (calls.push(["get"]), result),
    };
    const db = {
      collection: (name: string) => (calls.push(["collection", name]), query),
    } as unknown as Firestore;
    return { db, calls };
  };

  const dueQuery = [
    ["collection", "bugReportImageReservations"],
    ["where", "cleanupAt", "<=", NOW],
    ["orderBy", "cleanupAt"],
    ["limit", 100],
    ["get"],
  ];

  it("15 分ごとに東京リージョンで、1 インスタンスだけ動かす", () => {
    const { db } = createRecordingDb([]);
    expect(capture(cleanupExpiredBugReportImages(db)).options).toEqual({
      region: "asia-northeast1",
      schedule: "every 15 minutes",
      timeoutSeconds: 420,
      maxInstances: 1,
    });
  });

  it("今の時刻で、回収時刻を過ぎた予約を古い順に最大 100 件問い合わせる", async () => {
    const { db, calls } = createRecordingDb([]);

    await capture(cleanupExpiredBugReportImages(db)).handler({});

    expect(calls).toEqual(dueQuery);
  });

  it("回収時刻を過ぎた予約について、db・予約の ID・削除の関数・今の時刻の関数を reclaimExpiredImages へ渡す", async () => {
    const { db } = createRecordingDb(["r1"]);

    await capture(cleanupExpiredBugReportImages(db)).handler({});

    expect(jest.mocked(reclaimExpiredImages).mock.calls).toEqual([
      [db, "r1", expect.any(Function), Date.now],
    ]);
  });

  it("1 件目の回収が失敗しても記録して 2 件目を回収する", async () => {
    const { db } = createRecordingDb(["r1", "r2"]);
    const fn = capture(cleanupExpiredBugReportImages(db));
    jest
      .mocked(reclaimExpiredImages)
      .mockRejectedValueOnce(
        Object.assign(new Error("busy"), { code: "aborted" }),
      );

    await expect(fn.handler({})).resolves.toBeUndefined();

    expect(
      jest.mocked(reclaimExpiredImages).mock.calls.map(([, id]) => id),
    ).toEqual(["r1", "r2"]);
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

    // 既定のバケットは入口の冒頭で 1 回だけ取り、削除の関数はそれを使う（別のバケットを取らない）
    expect(storageBucket.mock.calls).toEqual([[]]);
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
    expect(
      capture(cleanupLateBugReportImage(db, "configured-bucket")).options,
    ).toEqual({
      region: "asia-northeast1",
      bucket: "configured-bucket",
      retry: true,
    });
  });

  it("イベントのパスと世代を removeLateImage へ渡す", async () => {
    await capture(cleanupLateBugReportImage(db, "configured-bucket")).handler(
      event,
    );

    expect(removeLateImage).toHaveBeenCalledWith(
      db,
      event.data.name,
      "111",
      expect.any(Function),
    );
  });

  it("渡す削除の関数は、イベントのバケットのファイルを、世代を指定して、無くてもよい形で消す", async () => {
    await capture(cleanupLateBugReportImage(db, "configured-bucket")).handler(
      event,
    );
    const remove = jest.mocked(removeLateImage).mock.calls[0][3];

    await remove("other/path.png", "222");

    expect(storageBucket).toHaveBeenCalledWith("event-bucket");
    expect(fakeBucket.remove).toHaveBeenCalledWith(
      "other/path.png",
      { generation: "222" },
      { ignoreNotFound: true },
    );
  });

  it("removeLateImage の失敗はそのまま外へ伝える（retry: true で再試行させる前提）", async () => {
    const error = new Error("not yet");
    jest.mocked(removeLateImage).mockRejectedValueOnce(error);

    await expect(
      capture(cleanupLateBugReportImage(db, "configured-bucket")).handler(
        event,
      ),
    ).rejects.toBe(error);
  });
});
