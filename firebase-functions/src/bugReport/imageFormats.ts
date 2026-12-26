export const REPORT_IMAGE_URL_TTL_MINUTES = 15;
export const MANAGED_REPORT_IMAGES_PREFIX = "bugReportManagedImages";

export const MAX_REPORT_IMAGES = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_FILE_NAME_PATTERN =
  /^[A-Za-z0-9_-]{1,64}\.(png|jpg|webp|gif)$/;

/** 報告の画像を置くフォルダ（末尾の / を含む） */
export const reportImageDir = (
  root: string,
  uid: string,
  reportId: string,
): string => `${root}/${uid}/${reportId}/`;
