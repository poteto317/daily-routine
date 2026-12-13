import type { Request } from "firebase-functions/https";
import type { Response } from "express";
import { authenticate } from "./authenticate";
import { respondWithError } from "./errorResponse";
import { readOnlyKey } from "./errors";
import { executeOperation } from "./executeOperation";
import type { HandlerDeps } from "./handlerDeps";
import { toStringQuery } from "./requestQuery";
import { matchRoute } from "./router";

/** 認証 → ルーティング → 回数制限 → 操作の実行 → 応答、の流れをつなぐ */
export const createAgentApiHandler =
  (deps: HandlerDeps) =>
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { uid, readOnly, keyHash } = await authenticate(
        req.headers.authorization,
        deps.resolveKey,
      );
      const route = matchRoute(req.method, req.path);
      // 許可するのは一覧取得だけ。操作が増えても既定で拒否する
      if (readOnly && route.action !== "list") throw readOnlyKey();
      // 読み取りは数えない。書き込みは、入力の誤りで失敗するものも含めて数える
      if (route.action !== "list") await deps.consumeWriteQuota(keyHash);
      const outcome = await executeOperation(deps, uid, route, {
        id: route.id,
        query: toStringQuery(req.query),
        body: req.body,
        now: deps.now(),
      });
      res.status(outcome.status).json(outcome.body);
    } catch (error) {
      respondWithError(res, error);
    }
  };
