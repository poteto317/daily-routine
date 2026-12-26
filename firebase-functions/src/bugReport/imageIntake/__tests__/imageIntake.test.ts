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
}));
import { createFakeFirestore } from "../../../agentApi/__tests__/fakeFirestore";
import { validateImageReport } from "../validateImageReport";
import {
  claimExpiredReservation,
  imageReservationRef,
  imageUsageRefs,
  releaseReservation,
  reserveImages,
  submitReservedReport,
} from "../imageReservations";
import { reclaimExpiredImages, removeLateImage } from "../imageCleanup";
import {
  MANAGED_REPORT_IMAGES_PREFIX,
  MAX_IMAGE_BYTES,
} from "../../imageFormats";

const now = 1000;
const pendingEnd = now + 60 * 60 * 1000;
// pendingEnd に回収の取得で deleting にした予約を、次に回収できる時刻（本番の RETRY_MS は 15 分）
const retryAt = pendingEnd + 15 * 60 * 1000;
const png = Buffer.from("iVBORw0KGgo=", "base64");
const pngAttachment = {
  contentType: "image/png",
  base64: png.toString("base64"),
};
const pngOf = (length: number): Buffer =>
  Buffer.concat([png, Buffer.alloc(length - png.length)]);
const meta = {
  appVersion: "1",
  userAgent: "",
  url: "/",
  locale: "ja",
  timezone: "Asia/Tokyo",
  createdAtClient: "2026-11-22T00:00:00.000Z",
};
const input = { description: "  sample  ", meta, images: [pngAttachment] };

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

describe("image report input", () => {
  it("retains only allowed text fields and uses decoded bytes", () => {
    const result = validateImageReport({
      ...input,
      uid: "another",
      status: "issued",
    });
    expect(result.fields).toEqual({
      title: "",
      description: "sample",
      stepsToReproduce: "",
      meta,
    });
    expect(result.images).toEqual([{ bytes: png, contentType: "image/png" }]);
  });

  it.each([
    { ...input, description: "  " },
    { ...input, images: [] },
    { ...input, images: Array(4).fill(pngAttachment) },
    {
      ...input,
      images: [{ ...pngAttachment, base64: pngAttachment.base64 + "?" }],
    },
    { ...input, images: [{ ...pngAttachment, contentType: "image/gif" }] },
    { ...input, images: [{ ...pngAttachment, base64: "A".repeat(7_000_000) }] },
  ])("denies malformed or oversized input", (body) => {
    expect(() => validateImageReport(body)).toThrow();
  });

  it("accepts an image of exactly 5MB", () => {
    const base64 = pngOf(MAX_IMAGE_BYTES).toString("base64");
    const { images } = validateImageReport({
      ...input,
      images: [{ ...pngAttachment, base64 }],
    });
    expect(images[0].bytes).toHaveLength(MAX_IMAGE_BYTES);
  });

  // 5MB + 1 バイトは base64 の長さが 5MB と同じになり、長さの確認だけでは拒めない
  it.each([
    ["5MB + 1 byte", pngOf(MAX_IMAGE_BYTES + 1).toString("base64")],
    ["an unsupported format", Buffer.from("plain text").toString("base64")],
    ["non canonical base64", `${pngAttachment.base64}?`],
  ])("reports %s as an invalid image", (_label, base64) => {
    expect(() =>
      validateImageReport({ ...input, images: [{ ...pngAttachment, base64 }] }),
    ).toThrow(
      expect.objectContaining({
        code: "invalid-argument",
        message: "Invalid report image",
      }),
    );
  });

  it("reports a base64 text over the length limit as an invalid report", () => {
    expect(() =>
      validateImageReport({
        ...input,
        images: [{ ...pngAttachment, base64: "A".repeat(7_000_000) }],
      }),
    ).toThrow(
      expect.objectContaining({
        code: "invalid-argument",
        message: "Invalid report",
      }),
    );
  });
});

describe("image reservations", () => {
  it("charges both counters, and publishes only a submitted report", async () => {
    const { db, get } = createFakeFirestore({});
    const images = await reserveOne(db);
    const { user, global } = imageUsageRefs(db, "user");
    expect(get(user.path)).toEqual({ count: 1, bytes: png.length });
    expect(get(global.path)).toEqual({ count: 1, bytes: png.length });
    expect(get("bugReports/report")).toBeUndefined();
    expect(images[0].path).toBe(
      `${MANAGED_REPORT_IMAGES_PREFIX}/user/report/0.png`,
    );

    await submitReservedReport(
      db,
      "report",
      validateImageReport(input).fields,
      () => pendingEnd - 1,
    );

    expect(get("bugReports/report")).toMatchObject({
      uid: "user",
      status: "pending",
      images,
    });
    expect(get(imageReservationRef(db, "report").path)).toMatchObject({
      status: "submitted",
    });
    await expect(
      claimExpiredReservation(db, "report", () => pendingEnd),
    ).resolves.toBeNull();
  });

  it.each([
    ["user", { count: 20, bytes: 0 }],
    ["user", { count: 1, bytes: 50 * 1024 * 1024 }],
    ["global", { count: 1000, bytes: 0 }],
    ["global", { count: 1, bytes: 2 * 1024 * 1024 * 1024 }],
  ] as const)("rejects if %s is at a quota boundary", async (kind, usage) => {
    const usagePath = imageUsageRefs(createFakeFirestore({}).db, "user")[kind]
      .path;
    const { db, get } = createFakeFirestore({ [usagePath]: usage });

    await expect(reserveOne(db)).rejects.toMatchObject({
      code: "resource-exhausted",
    });

    expect(get(imageReservationRef(db, "report").path)).toBeUndefined();
    expect(get(usagePath)).toEqual(usage);
  });

  it("keeps a failed deletion charged and releases both counters once on recovery", async () => {
    const { db, get } = createFakeFirestore({});
    await reserveOne(db);
    const reservationPath = imageReservationRef(db, "report").path;
    const remove = jest
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(undefined);

    await expect(
      reclaimExpiredImages(db, "report", remove, () => pendingEnd),
    ).rejects.toThrow("network");
    expect(get(reservationPath)).toMatchObject({ status: "deleting" });
    expect(get(imageUsageRefs(db, "user").global.path)).toEqual({
      count: 1,
      bytes: png.length,
    });
    await expect(
      submitReservedReport(
        db,
        "report",
        validateImageReport(input).fields,
        () => pendingEnd,
      ),
    ).rejects.toThrow();
    await reclaimExpiredImages(db, "report", remove, () => retryAt);
    await reclaimExpiredImages(db, "report", remove, () => retryAt);

    const { user, global } = imageUsageRefs(db, "user");
    expect(remove).toHaveBeenCalledTimes(2);
    expect(get(reservationPath)).toBeUndefined();
    expect(get(user.path)).toBeUndefined();
    expect(get(global.path)).toEqual({ count: 0, bytes: 0 });
  });

  it("retains the usage record while another reservation is charged", async () => {
    const { db, get } = createFakeFirestore({});
    await reserveOne(db);
    await reserveImages(
      db,
      "user",
      "other-report",
      [{ bytes: png, contentType: "image/png" }],
      now + 1,
    );

    await reclaimExpiredImages(db, "report", jest.fn(), () => pendingEnd);

    expect(get(imageUsageRefs(db, "user").user.path)).toEqual({
      count: 1,
      bytes: png.length,
    });
  });

  it("ignores legacy paths and pins orphan deletion to the event generation", async () => {
    const { db } = createFakeFirestore({});
    const [image] = await reserveOne(db);
    const remove = jest.fn();
    await removeLateImage(db, "bugReports/user/report/0.png", 123, remove);
    await removeLateImage(db, image.path, 123, remove);
    expect(remove).not.toHaveBeenCalled();

    await removeLateImage(db, image.path, 123, remove);
    expect(remove).not.toHaveBeenCalled();
    await claimExpiredReservation(db, "report", () => pendingEnd);
    await removeLateImage(db, image.path, 123, remove);

    expect(remove).toHaveBeenCalledWith(image.path, 123);
  });
});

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

  it("accepts a reservation reaching both count and byte limits exactly", async () => {
    const user = { count: 20, bytes: 50 * 1024 * 1024 };
    const global = { count: 1000, bytes: 2 * 1024 * 1024 * 1024 };
    const { db, get } = charged({
      [paths.user]: { count: user.count - 1, bytes: user.bytes - png.length },
      [paths.global]: {
        count: global.count - 1,
        bytes: global.bytes - png.length,
      },
    });

    await reserveOne(db);

    expect(get(paths.user)).toEqual(user);
    expect(get(paths.global)).toEqual(global);
    expect(get(paths.reservation)).toEqual(reservation());
  });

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
