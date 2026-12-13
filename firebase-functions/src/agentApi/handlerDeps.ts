import type { ResolvedApiKey } from "./apiKeyLookup";
import type { OperationOutcome } from "./operations/types";
import type { SyncDocData } from "./syncDoc";

/** ハンドラが外部（Firestore・時計）に依存する部分。テストでは差し替える */
export type HandlerDeps = {
  resolveKey: (key: string) => Promise<ResolvedApiKey | null>;
  readData: (
    uid: string,
    fields: readonly string[],
  ) => Promise<SyncDocData | null>;
  runWrite: (
    uid: string,
    build: (data: SyncDocData) => OperationOutcome,
    fields: readonly string[],
  ) => Promise<OperationOutcome>;
  /** 書き込みを 1 回数える。上限を超えていれば ApiError（429）を投げる */
  consumeWriteQuota: (keyHash: string) => Promise<void>;
  now: () => Date;
};
