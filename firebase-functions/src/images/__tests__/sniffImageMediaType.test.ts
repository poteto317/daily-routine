import { sniffImageMediaType } from "../sniffImageMediaType";

describe("sniffImageMediaType", () => {
  it("PNG のマジックナンバーを image/png と判定する", () => {
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01,
    ]);
    expect(sniffImageMediaType(png)).toBe("image/png");
  });

  it("JPEG のマジックナンバーを image/jpeg と判定する", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(sniffImageMediaType(jpeg)).toBe("image/jpeg");
  });

  it("GIF87a / GIF89a のマジックナンバーを image/gif と判定する", () => {
    expect(sniffImageMediaType(Buffer.from("GIF87a\x01\x00", "ascii"))).toBe(
      "image/gif",
    );
    expect(sniffImageMediaType(Buffer.from("GIF89a\x01\x00", "ascii"))).toBe(
      "image/gif",
    );
  });

  it("WebP (RIFF....WEBP) のマジックナンバーを image/webp と判定する", () => {
    const webp = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP", "ascii"),
      Buffer.from([0x56, 0x50, 0x38, 0x20]),
    ]);
    expect(sniffImageMediaType(webp)).toBe("image/webp");
  });

  it("RIFF で始まるが 8〜11 バイト目が WEBP でない場合は null を返す", () => {
    const wave = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from("WAVE", "ascii"),
    ]);
    expect(sniffImageMediaType(wave)).toBeNull();
  });

  it("PNG の途中までしか一致しないバイト列は null を返す", () => {
    const partialPng = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    expect(sniffImageMediaType(partialPng)).toBeNull();
    const corruptedPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x00,
    ]);
    expect(sniffImageMediaType(corruptedPng)).toBeNull();
  });

  it("空・短すぎるバッファ・SVG・HTML・PDF は null を返す", () => {
    expect(sniffImageMediaType(Buffer.alloc(0))).toBeNull();
    expect(sniffImageMediaType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(
      sniffImageMediaType(
        Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'>"),
      ),
    ).toBeNull();
    expect(
      sniffImageMediaType(Buffer.from("<!DOCTYPE html><html>")),
    ).toBeNull();
    expect(sniffImageMediaType(Buffer.from("%PDF-1.7\n"))).toBeNull();
  });
});
