import type { ResolvedApiKey } from "./apiKeyLookup";
import { extractBearerToken } from "./bearerToken";
import { ApiError } from "./errors";
import type { HandlerDeps } from "./handlerDeps";

const unauthorized = (): ApiError =>
  new ApiError(401, "unauthorized", "API キーが無効です");

/** Authorization ヘッダの Bearer キーから uid と権限を解決する。解決できなければ 401 */
export const authenticate = async (
  authorization: string | undefined,
  resolveKey: HandlerDeps["resolveKey"],
): Promise<ResolvedApiKey> => {
  const key = extractBearerToken(authorization);
  if (!key) throw unauthorized();
  const resolved = await resolveKey(key);
  if (!resolved) throw unauthorized();
  return resolved;
};
