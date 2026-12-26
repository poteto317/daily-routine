import { z } from "zod";
import { decodeBase64Image } from "../images/decodeBase64Image";

const MAX_BYTES = 2 * 1024 * 1024;

/** 2MB 以内の JPEG を base64 にした文字列だけを通す。 */
export const jpegPhoto = z
  .string()
  .refine(
    (image) => decodeBase64Image(image, MAX_BYTES)?.mediaType === "image/jpeg",
  );
