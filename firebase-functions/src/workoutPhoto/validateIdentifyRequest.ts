import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { sniffImageMediaType } from "../bugReport/imageFormats";

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTO_EXERCISES = 200;
export const MAX_PHOTO_FIELD_LENGTH = 200;

const fieldSchema = z.string().min(1).max(MAX_PHOTO_FIELD_LENGTH);
const requestSchema = z.object({
  image: z
    .string()
    .min(1)
    .max(4 * Math.ceil(MAX_PHOTO_BYTES / 3)),
  exercises: z
    .array(z.object({ id: fieldSchema, name: fieldSchema }))
    .min(1)
    .max(MAX_PHOTO_EXERCISES),
});

export type IdentifyRequest = z.output<typeof requestSchema>;

/** 写真の判定の入力を検証する。画像は 2MB 以下の JPEG の base64 だけを通す */
export const validateIdentifyRequest = (input: unknown): IdentifyRequest => {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Invalid request");
  }
  const bytes = Buffer.from(parsed.data.image, "base64");
  // Buffer は不正な文字を読み飛ばすため、再エンコードの一致で base64 かを確かめる
  if (
    bytes.length > MAX_PHOTO_BYTES ||
    sniffImageMediaType(bytes) !== "image/jpeg" ||
    bytes.toString("base64") !== parsed.data.image
  ) {
    throw new HttpsError("invalid-argument", "Invalid image");
  }
  return parsed.data;
};
