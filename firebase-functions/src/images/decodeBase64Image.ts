import {
  sniffImageMediaType,
  type ImageMediaType,
} from "./sniffImageMediaType";

export type DecodedImage = { bytes: Buffer; mediaType: ImageMediaType };

/** maxBytes の画像を base64 にしたときの最大の長さ */
export const maxBase64Length = (maxBytes: number): number =>
  4 * Math.ceil(maxBytes / 3);

/** 画像を展開せず、サイズ・形式の署名・Base64 の正規形を検査する。満たさなければ null */
export const decodeBase64Image = (
  encoded: string,
  maxBytes: number,
): DecodedImage | null => {
  if (encoded.length > maxBase64Length(maxBytes)) return null;
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length > maxBytes) return null;
  const mediaType = sniffImageMediaType(bytes);
  // Buffer は不正な文字を読み飛ばすため、再エンコードの一致も確かめる。
  if (!mediaType || bytes.toString("base64") !== encoded) return null;
  return { bytes, mediaType };
};
