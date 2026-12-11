import {
  FIRESTORE_DOC_MAX_BYTES,
  SYNC_UPLOAD_WARN_BYTES,
} from "../sync/constants";
import {
  confirmLargeSyncUploadOrThrow,
  measureSyncUploadBytes,
  shouldWarnLargeSyncUpload,
  SyncUploadCancelledError,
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

describe("uploadSize", () => {
  it("閾値定数は 786432 リテラル（上限の 75%）", () => {
    expect(FIRESTORE_DOC_MAX_BYTES).toBe(1_048_576);
    expect(SYNC_UPLOAD_WARN_BYTES).toBe(786432);
  });

  it("shouldWarnLargeSyncUpload は 786432 以上で true", () => {
    expect(shouldWarnLargeSyncUpload(786431)).toBe(false);
    expect(shouldWarnLargeSyncUpload(786432)).toBe(true);
  });

  it("measureSyncUploadBytes は JSON UTF-8 バイト数", () => {
    const bytes = measureSyncUploadBytes(baseSyncData);
    const expected = Buffer.byteLength(JSON.stringify(baseSyncData), "utf8");
    expect(bytes).toBe(expected);
  });

  it("SyncUploadCancelledError は code を持つ", () => {
    const error = new SyncUploadCancelledError();
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("upload-cancelled");
  });

  it("confirmLargeSyncUploadOrThrow は閾値未満なら何もしない", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    expect(() => confirmLargeSyncUploadOrThrow(baseSyncData)).not.toThrow();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("confirmLargeSyncUploadOrThrow は拒否で upload-cancelled", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    expect(() => confirmLargeSyncUploadOrThrow(largeSyncData)).toThrow(
      SyncUploadCancelledError,
    );
    confirm.mockRestore();
  });

  it("confirmLargeSyncUploadOrThrow は承認なら throw しない", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    expect(() => confirmLargeSyncUploadOrThrow(largeSyncData)).not.toThrow();
    expect(confirm).toHaveBeenCalled();
    confirm.mockRestore();
  });
});
