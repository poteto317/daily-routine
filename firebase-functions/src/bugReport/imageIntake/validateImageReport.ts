import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import {
  decodeBase64Image,
  maxBase64Length,
} from "../../images/decodeBase64Image";
import type { ImageMediaType } from "../../images/sniffImageMediaType";
import { MAX_IMAGE_BYTES, MAX_REPORT_IMAGES } from "../imageFormats";

const reportSchema = z.object({
  description: z.string().trim().min(1).max(2000),
  title: z.string().trim().max(100).default(""),
  stepsToReproduce: z.string().trim().max(2000).default(""),
  meta: z.object({
    appVersion: z.string().max(50),
    userAgent: z.string().max(500),
    url: z.string().max(2000),
    locale: z.string().max(20),
    timezone: z.string().max(30),
    createdAtClient: z.string().max(30),
  }),
  images: z
    .array(
      z.object({
        base64: z.string().min(4).max(maxBase64Length(MAX_IMAGE_BYTES)),
        contentType: z.string().max(10),
      }),
    )
    .min(1)
    .max(MAX_REPORT_IMAGES),
});

export type ImageReportFields = Omit<z.output<typeof reportSchema>, "images">;
export type DecodedReportImage = {
  bytes: Buffer;
  contentType: ImageMediaType;
};

export function validateImageReport(input: unknown): {
  fields: ImageReportFields;
  images: DecodedReportImage[];
} {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpsError("invalid-argument", "Invalid report");
  const { images, ...fields } = parsed.data;
  return {
    fields,
    images: images.map(({ base64, contentType }) => {
      const image = decodeBase64Image(base64, MAX_IMAGE_BYTES);
      if (!image || image.mediaType !== contentType) {
        throw new HttpsError("invalid-argument", "Invalid report image");
      }
      return { bytes: image.bytes, contentType: image.mediaType };
    }),
  };
}
