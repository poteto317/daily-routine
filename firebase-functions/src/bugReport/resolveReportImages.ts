import {
  sniffImageMediaType,
  type ImageMediaType,
} from "../images/sniffImageMediaType";
import {
  IMAGE_FILE_NAME_PATTERN,
  MANAGED_REPORT_IMAGES_PREFIX,
  MAX_IMAGE_BYTES,
  MAX_REPORT_IMAGES,
  reportImageDir,
} from "./imageFormats";

export interface WarnLogger {
  warn(message: string): void;
}

export interface ResolvedImage {
  readonly mediaType: ImageMediaType;
  readonly data: Buffer;
  readonly url: string;
}

export interface ResolveReportImagesResult {
  readonly images: ResolvedImage[];
  readonly skippedCount: number;
}

export interface ImageStore {
  getSize(path: string): Promise<number | null>;
  download(path: string): Promise<Buffer>;
  getDownloadUrl(path: string): Promise<string>;
}

export interface ResolveReportImagesParams {
  readonly uid: string;
  readonly reportId: string;
  readonly images: unknown;
  readonly store: ImageStore;
  readonly logger: WarnLogger;
}

type SkipReason =
  | "invalid_path"
  | "missing"
  | "too_large"
  | "download_failed"
  | "unsupported_format"
  | "url_failed";

export function countReferencedImages(images: unknown): number {
  if (!Array.isArray(images)) {
    return 0;
  }
  return Math.min(images.length, MAX_REPORT_IMAGES);
}

function extractValidPath(
  entry: unknown,
  uid: string,
  reportId: string,
): string | null {
  if (entry === null || typeof entry !== "object") {
    return null;
  }
  const path = (entry as { path?: unknown }).path;
  if (typeof path !== "string" || path.includes("..")) {
    return null;
  }
  const prefix = ["bugReports", MANAGED_REPORT_IMAGES_PREFIX]
    .map((root) => reportImageDir(root, uid, reportId))
    .find((candidate) => path.startsWith(candidate));
  if (!prefix) {
    return null;
  }
  const fileName = path.slice(prefix.length);
  if (!IMAGE_FILE_NAME_PATTERN.test(fileName)) {
    return null;
  }
  return path;
}

async function resolveImage(
  entry: unknown,
  uid: string,
  reportId: string,
  store: ImageStore,
): Promise<ResolvedImage | SkipReason> {
  const path = extractValidPath(entry, uid, reportId);
  if (!path) {
    return "invalid_path";
  }

  let size: number | null;
  try {
    size = await store.getSize(path);
  } catch {
    return "missing";
  }

  if (size === null || size <= 0) {
    return "missing";
  }

  if (size > MAX_IMAGE_BYTES) {
    return "too_large";
  }

  let data: Buffer;
  try {
    data = await store.download(path);
  } catch {
    return "download_failed";
  }

  if (data.length <= 0) {
    return "missing";
  }

  if (data.length > MAX_IMAGE_BYTES) {
    return "too_large";
  }

  const mediaType = sniffImageMediaType(data);
  if (!mediaType) {
    return "unsupported_format";
  }

  let url: string;
  try {
    url = await store.getDownloadUrl(path);
  } catch {
    return "url_failed";
  }

  return { mediaType, data, url };
}

export async function resolveReportImages({
  uid,
  reportId,
  images,
  store,
  logger,
}: ResolveReportImagesParams): Promise<ResolveReportImagesResult> {
  if (!Array.isArray(images) || images.length === 0) {
    return { images: [], skippedCount: 0 };
  }

  const candidates = images.slice(0, MAX_REPORT_IMAGES);
  const resolved: ResolvedImage[] = [];
  let skippedCount = 0;

  for (const [index, entry] of candidates.entries()) {
    const result = await resolveImage(entry, uid, reportId, store);
    if (typeof result === "string") {
      skippedCount += 1;
      logger.warn(
        `[onBugReportCreated] Report ${reportId}: skipped image #${index + 1} (${result})`,
      );
    } else {
      resolved.push(result);
    }
  }
  return { images: resolved, skippedCount };
}
