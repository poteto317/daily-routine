import { SYNC_UPLOAD_WARN_BYTES } from "../sync/constants";
import {
  confirmLargeSyncUploadOrThrow,
  isSyncUploadCancelledError,
} from "../sync/uploadSize";
import type { SyncData } from "../sync/types";

const baseSyncData = {
  routines: [],
  lastModified: 1,
  deviceId: "d1",
} as unknown as SyncData;

const largeSyncData = {
  ...baseSyncData,
  pad: "x".repeat(SYNC_UPLOAD_WARN_BYTES),
} as unknown as SyncData;

/** `{"pad":"..."}` の UTF-8 バイト数がちょうど指定値になるペイロード */
const payloadOfBytes = (bytes: number): SyncData => {
  const wrapperBytes = Buffer.byteLength('{"pad":""}', "utf8");
  return { pad: "x".repeat(bytes - wrapperBytes) } as unknown as SyncData;
};

describe("uploadSize", () => {
  it("閾値定数は 786432 リテラル（上限の 75%）", () => {
    expect(SYNC_UPLOAD_WARN_BYTES).toBe(786432);
  });

  it("閾値未満なら confirm しない", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    expect(() => confirmLargeSyncUploadOrThrow(baseSyncData)).not.toThrow();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("786431 バイトでは confirm せず、786432 バイトでは拒否するとキャンセルする", () => {
    const below = payloadOfBytes(SYNC_UPLOAD_WARN_BYTES - 1);
    const atLimit = payloadOfBytes(SYNC_UPLOAD_WARN_BYTES);
    expect(Buffer.byteLength(JSON.stringify(below), "utf8")).toBe(
      SYNC_UPLOAD_WARN_BYTES - 1,
    );
    expect(Buffer.byteLength(JSON.stringify(atLimit), "utf8")).toBe(
      SYNC_UPLOAD_WARN_BYTES,
    );

    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    expect(() => confirmLargeSyncUploadOrThrow(below)).not.toThrow();
    expect(confirm).not.toHaveBeenCalled();

    try {
      confirmLargeSyncUploadOrThrow(atLimit);
      throw new Error("expected cancel");
    } catch (error) {
      expect(isSyncUploadCancelledError(error)).toBe(true);
    }
    expect(confirm).toHaveBeenCalledTimes(1);
    confirm.mockRestore();
  });

  it("閾値以上で拒否すると upload-cancelled", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    try {
      confirmLargeSyncUploadOrThrow(largeSyncData);
      throw new Error("expected cancel");
    } catch (error) {
      expect(isSyncUploadCancelledError(error)).toBe(true);
      expect((error as { code: string }).code).toBe("upload-cancelled");
    }
    confirm.mockRestore();
  });

  it("confirmLargeSyncUploadOrThrow は承認なら throw しない", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    expect(() => confirmLargeSyncUploadOrThrow(largeSyncData)).not.toThrow();
    expect(confirm).toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("dailyHistory が 850 KB 超でも月別分割後の各文書が 786432 未満なら警告しない", () => {
    const dailyHistory: Record<string, unknown> = {};
    for (let month = 1; month <= 10; month += 1) {
      const mm = String(month).padStart(2, "0");
      dailyHistory[`2026-${mm}-01`] = {
        date: `2026-${mm}-01`,
        completedRoutineIds: [],
        routineSnapshots: [{ id: "r1", title: "x".repeat(90_000) }],
      };
    }
    const bigButSplit = {
      ...baseSyncData,
      dailyHistory,
    } as unknown as SyncData;
    expect(Buffer.byteLength(JSON.stringify(bigButSplit), "utf8")).toBeGreaterThan(
      850_000,
    );
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    expect(() => confirmLargeSyncUploadOrThrow(bigButSplit)).not.toThrow();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("baseDoc が最大のケースと特定月が最大のケースで閾値以上を検出する", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    const largeBase = {
      ...baseSyncData,
      dailyHistory: { "2026-01-01": { date: "2026-01-01" } },
      pad: "x".repeat(SYNC_UPLOAD_WARN_BYTES),
    } as unknown as SyncData;
    expect(() => confirmLargeSyncUploadOrThrow(largeBase)).toThrow();

    const largeMonth = {
      ...baseSyncData,
      dailyHistory: {
        "2026-01-01": {
          date: "2026-01-01",
          pad: "x".repeat(SYNC_UPLOAD_WARN_BYTES),
        },
      },
    } as unknown as SyncData;
    expect(() => confirmLargeSyncUploadOrThrow(largeMonth)).toThrow();
    expect(confirm).toHaveBeenCalledTimes(2);
    confirm.mockRestore();
  });
});

it("TextEncoder がない環境でも日本語の UTF-8 バイト数で判定する", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "TextEncoder");
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  try {
    Object.defineProperty(globalThis, "TextEncoder", {
      configurable: true,
      value: undefined,
    });
    const pad = "あ".repeat(SYNC_UPLOAD_WARN_BYTES / 3);
    confirmLargeSyncUploadOrThrow({ pad } as unknown as SyncData);
    expect(confirm).toHaveBeenCalledTimes(1);
  } finally {
    confirm.mockRestore();
    if (original) Object.defineProperty(globalThis, "TextEncoder", original);
    else Reflect.deleteProperty(globalThis, "TextEncoder");
  }
});
