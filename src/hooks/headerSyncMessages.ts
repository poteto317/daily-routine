/** ヘッダーの同期ボタンの確認文と、結果のメッセージ */

import type { HeaderSyncResult } from "./useHeaderSync";

export const HEADER_SYNC_CONFIRM_MESSAGES = {
  upload: "ローカルデータをクラウドにアップロードしますか？",
  download: "クラウドデータをダウンロードしてローカルデータを上書きしますか？",
} as const;

const HEADER_SYNC_MESSAGES = {
  uploaded: "現在のローカルデータをクラウドへアップロードしました。",
  downloaded:
    "最後にアップロードされたクラウドデータをダウンロードして反映します。",
  error: "同期に失敗しました。通信状況を確認して再試行してください。",
} as const;

export const getHeaderSyncFeedbackMessage = (
  result: HeaderSyncResult,
): string | null => {
  if (result === "skipped" || result === "cancelled") return null;

  if (result === "uploaded") return HEADER_SYNC_MESSAGES.uploaded;

  if (result === "downloaded") return HEADER_SYNC_MESSAGES.downloaded;

  return HEADER_SYNC_MESSAGES.error;
};
