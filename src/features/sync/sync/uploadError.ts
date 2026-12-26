import texts from "../locales/ja.json";

/** やり直せば成功しうる失敗の文言。SDK の英語の文言を画面に出さない */
const TRANSIENT_ERROR_MESSAGES: Record<string, string> = {
  // SDK が 1 要求 15 秒で打ち切った
  "deadline-exceeded": texts.syncError.timeout,
  unavailable: texts.syncError.uploadFailed,
  "auth/network-request-failed": texts.syncError.uploadFailed,
  // サーバー側の一時的な失敗や、ほかの書き込みとの競合
  aborted: texts.syncError.uploadFailed,
  internal: texts.syncError.uploadFailed,
  "resource-exhausted": texts.syncError.uploadFailed,
  unauthenticated: texts.syncError.uploadFailed,
  unknown: texts.syncError.uploadFailed,
  cancelled: texts.syncError.uploadFailed,
};

const DOCUMENT_TOO_LARGE_MESSAGE_PATTERN = /maximum size|1,?048,?576/i;

/** 一時的な失敗やサイズ超過なら、画面に出す文言のエラーに変える。ほかはそのまま返す */
export const toUploadError = (error: unknown): unknown => {
  const err = error as { code?: unknown; message?: unknown } | null;
  const code = err?.code;
  if (
    code === "invalid-argument" &&
    typeof err?.message === "string" &&
    DOCUMENT_TOO_LARGE_MESSAGE_PATTERN.test(err.message)
  ) {
    return new Error(texts.syncError.documentTooLarge, { cause: error });
  }
  const message =
    typeof code === "string" ? TRANSIENT_ERROR_MESSAGES[code] : undefined;
  return message ? new Error(message, { cause: error }) : error;
};
