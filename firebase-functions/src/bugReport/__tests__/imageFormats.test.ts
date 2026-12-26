import {
  IMAGE_FILE_NAME_PATTERN,
  MAX_IMAGE_BYTES,
  MAX_REPORT_IMAGES,
  reportImageDir,
} from "../imageFormats";

describe("imageFormats", () => {
  describe("constants", () => {
    it("上限値とファイル名パターンが仕様通り定義されている", () => {
      expect(MAX_REPORT_IMAGES).toBe(3);
      expect(MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
      expect(IMAGE_FILE_NAME_PATTERN.source).toBe(
        "^[A-Za-z0-9_-]{1,64}\\.(png|jpg|webp|gif)$",
      );
    });

    it("IMAGE_FILE_NAME_PATTERN が有効なファイル名に一致し不正なファイル名を拒否する", () => {
      expect(IMAGE_FILE_NAME_PATTERN.test("a1_-Z.png")).toBe(true);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.jpg")).toBe(true);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.webp")).toBe(true);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.gif")).toBe(true);
      expect(IMAGE_FILE_NAME_PATTERN.test(`${"a".repeat(64)}.png`)).toBe(true);

      expect(IMAGE_FILE_NAME_PATTERN.test(`${"a".repeat(65)}.png`)).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.jpeg")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.svg")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("../x.png")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("a/b.png")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("x.png.exe")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test(".png")).toBe(false);
      expect(IMAGE_FILE_NAME_PATTERN.test("")).toBe(false);
    });
  });

  it("報告の画像のフォルダは 保存先/uid/報告 ID/ になる", () => {
    expect(reportImageDir("root", "user", "report")).toBe("root/user/report/");
  });
});
