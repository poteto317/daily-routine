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
  /** キーの利用時刻だけを更新する。失敗しても投げない */
  recordKeyUse: (keyHash: string) => Promise<void>;
  /** 書き込みを 1 回数え、利用時刻も更新する。上限を超えていれば何も書かずに ApiError（429）を投げる */
  consumeWriteQuota: (keyHash: string) => Promise<void>;
  now: () => Date;
};
