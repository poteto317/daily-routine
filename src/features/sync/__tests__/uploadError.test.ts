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

  it.each([[errorOf("permission-denied")], [errorOf(1)], [null], ["文字列"]])(
    "一時的な失敗でなければ、そのまま返す: %p",
    (error) => {
      expect(toUploadError(error)).toBe(error);
    },
  );
});
