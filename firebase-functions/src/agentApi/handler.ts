import type { Request } from "firebase-functions/https";
import type { Response } from "express";
import type { ResolvedApiKey } from "./apiKeyLookup";
import { authenticate } from "./authenticate";
import { respondWithError } from "./errorResponse";
import { ApiError, readOnlyKey } from "./errors";
import { executeOperation } from "./executeOperation";
import type { HandlerDeps } from "./handlerDeps";
import type { OperationOutcome } from "./operations/types";
import { toStringQuery } from "./requestQuery";
import { matchRoute, type RouteMatch } from "./router";

/**
 * 経路と権限を確かめ、書き込みなら回数を数える（利用時刻も一緒に書く）。
 * ここで断る要求では、利用時刻だけを更新し終えてから失敗を返す。
 */
const admitRequest = async (
  deps: HandlerDeps,
  req: Request,
  { readOnly, keyHash }: ResolvedApiKey,
): Promise<RouteMatch> => {
  try {
    const route = matchRoute(req.method, req.path);
    // 許可するのは一覧取得だけ。操作が増えても既定で拒否する
    if (readOnly && route.action !== "list") throw readOnlyKey();
    // 読み取りは数えない。書き込みは、入力の誤りで失敗するものも含めて数える
    if (route.action !== "list") await deps.consumeWriteQuota(keyHash);
    return route;
  } catch (error) {
    // 401 は、認証の後にキーが失効したとき。更新する文書が無い
    const isRevoked = error instanceof ApiError && error.status === 401;
    if (!isRevoked) await deps.recordKeyUse(keyHash);
    throw error;
  }
};

/**
 * 操作を実行する。一覧では、利用時刻の更新をデータの読み取りと同時に進める。
 * 応答の後に残した処理は終わる保証が無いので、失敗したときも更新を待つ。
 */
const runOperation = async (
  deps: HandlerDeps,
  req: Request,
  { uid, keyHash }: ResolvedApiKey,
  route: RouteMatch,
): Promise<OperationOutcome> => {
  const keyUse =
    route.action === "list" ? deps.recordKeyUse(keyHash) : undefined;
  try {
    return await executeOperation(deps, uid, route, {
      id: route.id,
      query: toStringQuery(req.query),
      body: req.body,
      now: deps.now(),
    });
  } finally {
    await keyUse;
  }
};

/** 認証 → 経路・権限・回数の確認 → 操作の実行 → 応答、の流れをつなぐ */
export const createAgentApiHandler =
  (deps: HandlerDeps) =>
  async (req: Request, res: Response): Promise<void> => {
    try {
      const key = await authenticate(
        req.headers.authorization,
        deps.resolveKey,
      );
      const route = await admitRequest(deps, req, key);
      const outcome = await runOperation(deps, req, key, route);
      res.status(outcome.status).json(outcome.body);
    } catch (error) {
      respondWithError(res, error);
    }
  };
