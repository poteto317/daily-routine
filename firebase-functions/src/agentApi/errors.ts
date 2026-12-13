export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** 再試行までの秒数。あればエラー応答に Retry-After ヘッダを付ける */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const notFound = (what: string): ApiError =>
  new ApiError(404, "not_found", `${what}が見つかりません`);

/** 同期データ（users/{uid}）が未作成のとき。先にアプリからのアップロードが必要 */
export const noSyncData = (): ApiError =>
  new ApiError(
    404,
    "no_sync_data",
    "同期データがありません。先にアプリからクラウドへアップロードしてください",
  );

/** 更新リクエストに更新対象のフィールドが 1 つも無いとき */
export const emptyPatch = (): ApiError =>
  new ApiError(400, "empty_patch", "更新するフィールドを指定してください");

/**
 * 書き込み対象のフィールドが同期ドキュメントに無いとき（古いアプリでアップロードされた場合）。
 * API がフィールドを新しく作ると、アプリの「リモートに無いフィールドはローカルを保つ」保護が
 * 効かなくなり、次のダウンロードでローカルの既存データが置き換わってしまうため、書き込まない。
 */
export const outdatedSyncData = (): ApiError =>
  new ApiError(
    409,
    "outdated_sync_data",
    "同期データが古い形式のため更新できません。最新のアプリからクラウドへアップロードしてから再度お試しください",
  );

/** 読み取り専用キーで一覧取得以外を要求したとき */
export const readOnlyKey = (): ApiError =>
  new ApiError(
    403,
    "read_only_key",
    "このキーは読み取り専用のため書き込めません",
  );

export const unauthorized = (): ApiError =>
  new ApiError(401, "unauthorized", "API キーが無効です");

/** 1 つのキーの書き込みが上限を超えたとき */
export const rateLimited = (
  retryAfterSeconds: number,
  limit: number,
): ApiError =>
  new ApiError(
    429,
    "rate_limited",
    `書き込みの回数が上限（1 分間に ${limit} 回）を超えました。時間をおいて再度お試しください`,
    retryAfterSeconds,
  );
