import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { jpegPhoto } from "../claude/photoSchema";

export const MAX_PHOTO_EXERCISES = 200;
export const MAX_PHOTO_FIELD_LENGTH = 200;

const fieldSchema = z.string().min(1).max(MAX_PHOTO_FIELD_LENGTH);
const requestSchema = z.object({
  image: jpegPhoto,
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
  return parsed.data;
};
