/** @jest-environment node */
import { decodeBase64Image, maxBase64Length } from "../decodeBase64Image";

const jpegOf = (length: number): Buffer => {
  const bytes = Buffer.alloc(length);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
};

describe("maxBase64Length", () => {
  it.each([3, 4, 5, 6])("%i バイトの base64 の長さと一致する", (length) => {
    expect(maxBase64Length(length)).toBe(
      Buffer.alloc(length).toString("base64").length,
    );
  });
});

describe("decodeBase64Image", () => {
  it("上限ちょうどの画像を、中身と形式にして返す", () => {
    const bytes = jpegOf(16);
    expect(decodeBase64Image(bytes.toString("base64"), 16)).toEqual({
      bytes,
      mediaType: "image/jpeg",
    });
  });

  it.each([
    // 17 バイトと 18 バイトの base64 は同じ長さになる
    [
      "長さは上限内だがバイト数が上限を超える",
      jpegOf(18).toString("base64"),
      17,
    ],
    ["長さが上限を超える", jpegOf(32).toString("base64"), 16],
    ["空", "", 16],
    ["対応していない形式", Buffer.from("plain").toString("base64"), 16],
    ["不正な文字を含む", `${jpegOf(9).toString("base64")}!`, 16],
    ["末尾の = が無い", jpegOf(10).toString("base64").replace(/=+$/, ""), 16],
  ])("%s場合は null を返す", (_label, encoded, maxBytes) => {
    expect(decodeBase64Image(encoded, maxBytes)).toBeNull();
  });
});
