import { toStorageWriteFailureReason } from "../storageWriteFailureReason";

describe("toStorageWriteFailureReason", () => {
  it("QuotaExceededError を上限超過と判定する（Chrome/Safari）", () => {
    expect(
      toStorageWriteFailureReason(
        new DOMException("full", "QuotaExceededError"),
      ),
    ).toBe("quota-exceeded");
  });

  it("NS_ERROR_DOM_QUOTA_REACHED を上限超過と判定する（Firefox）", () => {
    expect(
      toStorageWriteFailureReason(
        new DOMException("full", "NS_ERROR_DOM_QUOTA_REACHED"),
      ),
    ).toBe("quota-exceeded");
  });

  it("それ以外の DOMException は上限超過としない", () => {
    expect(
      toStorageWriteFailureReason(new DOMException("denied", "SecurityError")),
    ).toBe("unknown");
  });

  it("DOMException 以外は上限超過としない", () => {
    // name だけを見て判定すると、同じ名前を持つ普通の Error を
    // 誤って上限超過と扱ってしまう
    expect(toStorageWriteFailureReason(new Error("QuotaExceededError"))).toBe(
      "unknown",
    );
    expect(toStorageWriteFailureReason(undefined)).toBe("unknown");
  });

  it("上限超過は quota-exceeded になる", () => {
    expect(
      toStorageWriteFailureReason(
        new DOMException("full", "QuotaExceededError"),
      ),
    ).toBe("quota-exceeded");
  });

  it("それ以外は unknown になる", () => {
    expect(toStorageWriteFailureReason(new Error("boom"))).toBe("unknown");
    expect(toStorageWriteFailureReason(undefined)).toBe("unknown");
  });
});
