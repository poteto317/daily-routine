/** ヘッダーの同期ボタンを押した結果のメッセージ */

import type { HeaderSyncResult } from "./useHeaderSync";
import texts from "./locales/ja.json";

const HEADER_SYNC_MESSAGES = texts.headerSync.feedback;

export const getHeaderSyncFeedbackMessage = (
  result: HeaderSyncResult,
): string | null => {
  if (result === "skipped" || result === "cancelled") return null;

  if (result === "uploaded") return HEADER_SYNC_MESSAGES.uploaded;

  if (result === "downloaded") return HEADER_SYNC_MESSAGES.downloaded;

  return HEADER_SYNC_MESSAGES.error;
};
