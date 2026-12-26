import { imageDimensionsFromData } from "image-dimensions";
import { UnreadablePhotoError } from "./unreadablePhotoError";

const MAX_HEADER_BYTES = 1024 * 1024;
const MAX_EDGE = 16_384;
const MAX_PIXELS = 50_000_000;

/** 圧縮後のサイズが小さくても、巨大な画像を原寸で展開しない。 */
export const checkPhotoDimensions = async (file: File): Promise<void> => {
  const header = await file.slice(0, MAX_HEADER_BYTES).arrayBuffer();
  const size = imageDimensionsFromData(new Uint8Array(header));
  if (
    !size ||
    size.width <= 0 ||
    size.height <= 0 ||
    size.width > MAX_EDGE ||
    size.height > MAX_EDGE ||
    size.width * size.height > MAX_PIXELS
  ) {
    throw new UnreadablePhotoError();
  }
};
