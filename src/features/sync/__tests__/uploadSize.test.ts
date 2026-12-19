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
