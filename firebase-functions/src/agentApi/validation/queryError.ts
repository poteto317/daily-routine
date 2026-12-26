import { ApiError } from "../errors";

/** クエリの検証エラー（400 invalid_query）を作る */
export const invalidQuery = (message: string): ApiError =>
  new ApiError(400, "invalid_query", message);
