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
  now: () => Date;
};
