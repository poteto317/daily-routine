import { z } from "zod";
import { sniffImageMediaType } from "../bugReport/imageFormats";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_LENGTH = 4 * Math.ceil(MAX_BYTES / 3);

/** 画像を展開せず、JPEG の署名・サイズ・Base64 の正規形を検査する。 */
export const jpegPhoto = z.string().refine((image) => {
  if (!image.length || image.length > MAX_LENGTH) return false;
  const bytes = Buffer.from(image, "base64");
  // Buffer は不正な文字を読み飛ばすため、再エンコードの一致も確かめる。
  return (
    bytes.length <= MAX_BYTES &&
    sniffImageMediaType(bytes) === "image/jpeg" &&
    bytes.toString("base64") === image
  );
});
