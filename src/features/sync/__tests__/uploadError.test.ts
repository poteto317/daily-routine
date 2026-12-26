import { toUploadError } from "../sync/uploadError";

const errorOf = (code: unknown) =>
  Object.assign(new Error("SDK message"), { code });

describe("toUploadError", () => {
  it.each([
    ["deadline-exceeded", "同期がタイムアウトしました"],
    ["unavailable", "アップロードに失敗しました"],
    ["auth/network-request-failed", "アップロードに失敗しました"],
    ["aborted", "アップロードに失敗しました"],
    ["internal", "アップロードに失敗しました"],
    ["resource-exhausted", "アップロードに失敗しました"],
    ["unauthenticated", "アップロードに失敗しました"],
    ["unknown", "アップロードに失敗しました"],
    ["cancelled", "アップロードに失敗しました"],
  ])("%s は「%s」に変え、元のエラーを cause に残す", (code, message) => {
    const original = errorOf(code);

    expect(toUploadError(original)).toMatchObject({ message, cause: original });
  });

  it.each([
    ["Document exceeds the maximum size of 1,048,576 bytes"],
    ["maximum size exceeded"],
    ["limit is 1048576"],
  ])("invalid-argument のサイズ超過メッセージ（%s）は分かりやすい文言に変える", (sdkMessage) => {
    const original = Object.assign(new Error(sdkMessage), {
      code: "invalid-argument",
    });
    expect(toUploadError(original)).toMatchObject({
      message: "同期データのサイズが上限を超えているためアップロードできません",
      cause: original,
    });
  });

  it("code のみ一致・メッセージのみ一致の負例は変換しない", () => {
    const codeOnly = Object.assign(new Error("other invalid argument"), {
      code: "invalid-argument",
    });
    const messageOnly = Object.assign(
      new Error("Document exceeds the maximum size of 1,048,576 bytes"),
      { code: "permission-denied" },
    );
    expect(toUploadError(codeOnly)).toBe(codeOnly);
    expect(toUploadError(messageOnly)).toBe(messageOnly);
  });

  it.each([[errorOf("permission-denied")], [errorOf(1)], [null], ["文字列"]])(
    "一時的な失敗でなければ、そのまま返す: %p",
    (error) => {
      expect(toUploadError(error)).toBe(error);
    },
  );
});
