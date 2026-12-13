# agent API キーごとの書き込み頻度上限 実装プラン

設計書: docs/superpowers/specs/2026-12-13-agent-api-write-rate-limit-design.md（振る舞いの正はこの設計書）

実装後のレビューで次を変えた（以下の記述は変更前のもの）: `rateLimited` は `rateLimited(retryAfterSeconds, limit)` とし、文言の回数は引数から組み立てる。

各 Task はテストを先に書き、失敗を確認してから実装する。agentApi のテストは直下の `npm test -- firebase-functions/src/agentApi` で走る（`firebase-functions/` に test スクリプトは無く、そこの `npm run build` はテストも含めた型検査）。新しいテストファイルの先頭に `/** @jest-environment node */` を付ける。

## Task 1: 回数の計算と保存

- [ ] `firebase-functions/src/agentApi/writeRateLimit.ts` を作る。

```ts
import type { Firestore } from "../adminSdk";

export const WRITE_LIMIT_PER_WINDOW = 60;
export const WRITE_WINDOW_MS = 60_000;

export type WriteWindow = {
  writeWindowStart: number;
  writeWindowCount: number;
};

export type WriteDecision =
  | { allowed: true; next: WriteWindow }
  | { allowed: false; retryAfterSeconds: number };

/** 保存済みの欄と現在時刻から、この書き込みを通すかを決める */
export const decideWrite = (
  data: { writeWindowStart?: unknown; writeWindowCount?: unknown },
  nowMs: number,
): WriteDecision => {
  const { writeWindowStart: start, writeWindowCount: count } = data;
  const active =
    typeof start === "number" &&
    Number.isFinite(start) &&
    typeof count === "number" &&
    Number.isFinite(count) &&
    nowMs - start < WRITE_WINDOW_MS &&
    start - nowMs < WRITE_WINDOW_MS;
  if (!active) {
    return {
      allowed: true,
      next: { writeWindowStart: nowMs, writeWindowCount: 1 },
    };
  }
  if (count >= WRITE_LIMIT_PER_WINDOW) {
    const remainingMs = Math.min(
      start + WRITE_WINDOW_MS - nowMs,
      WRITE_WINDOW_MS,
    );
    return { allowed: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) };
  }
  return {
    allowed: true,
    next: { writeWindowStart: start, writeWindowCount: count + 1 },
  };
};
```

同じファイルに `consumeWriteQuota(db: Firestore, keyHash: string, nowMs: number): Promise<void>` を置く。`db.runTransaction` で `apiKeys/{keyHash}` を読み、無ければ 401（`authenticate.ts` と同じ `unauthorized`。`errors.ts` へ移して両方が使う）、`decideWrite` が拒否なら `rateLimited(retryAfterSeconds)` を投げて書かない、許可なら `transaction.update(ref, next)`（`set` は使わない）。

- [ ] `errors.ts`: `ApiError` に任意の第 4 引数 `retryAfterSeconds?: number` を足し、`rateLimited(retryAfterSeconds)`（429、`rate_limited`、「書き込みの回数が上限（1 分間に 60 回）を超えました。時間をおいて再度お試しください」）と `unauthorized()` を置く。
- [ ] `errorResponse.ts` の `sendError`: `error.retryAfterSeconds` があれば `res.set("Retry-After", String(...))` を `status` の前に呼ぶ。テストの応答の代用品に `set` が無ければ足す。
- [ ] テスト `__tests__/writeRateLimit.test.ts`: 1 回目は新しい区間 / 60 回目は許可、61 回目は拒否と残り秒数（切り上げ） / ちょうど 60,000 ms で新しい区間 / 欄が数値でない場合は新しい区間 / 未来の開始時刻（60 秒未満は同じ区間で上限 60 秒、60 秒以上は新しい区間） / `consumeWriteQuota` は拒否時に欄を変えない、ドキュメントが無ければ 401 で作らない（`__tests__/fakeFirestore.ts` を使う。`apiKeys` のトランザクションの read / update に足りない機能があれば足す）。

## Task 2: ハンドラへの組み込み

- [ ] `apiKeyLookup.ts` の `ResolvedApiKey` に `keyHash: string` を足して返す。`resolveKey` を代用するテストと `toEqual` の期待を直す。
- [ ] `handlerDeps.ts` に `consumeWriteQuota: (keyHash: string) => Promise<void>` を足し、`firestoreDeps.ts` で `consumeWriteQuota(db, keyHash, writeDeps.now())` をつなぐ。`HandlerDeps` を作るテストすべてに足す。
- [ ] `handler.ts`: 読み取り専用の判定の後、`route.action !== "list"` なら `await deps.consumeWriteQuota(keyHash)` してから `executeOperation`。
- [ ] テスト `handler.test.ts`: list では呼ばない / create・update・remove で呼ぶ / 読み取り専用キーは 403 で呼ばない / 上限超過は 429、`Retry-After`、`runWrite` を呼ばない / 数える処理の失敗は 500 で `runWrite` を呼ばない。`firestoreDeps.test.ts` に実際のつなぎ（61 回目が 429）を足す。不正な body の POST（400）では数え、存在しないパス（404）と PUT（405）では数えないことも確かめる。

## Task 3: 画面と文書

- [ ] 設計書の「画面と文書」のとおり直す。`ja.json` の文言を固定しているテストがあれば合わせる。`features.md` と `architecture.md` には `prettier --write` を掛けない。
- [ ] 検証: 直下で `npm test && npm run lint && npm run typecheck && npm run build`、`firebase-functions/` で `npm run build`。反映に `firebase deploy --only functions:agentApi` が必要なことを PR 本文と完了報告に書く（デプロイはしない）。
