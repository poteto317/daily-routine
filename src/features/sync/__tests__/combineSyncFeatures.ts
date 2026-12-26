import type { SyncFeatureEntry } from "../sync/syncFeature";
import type { SyncPayload } from "../sync/types";

/** 隣り合わせて登録するエントリを、登録順にまとめて呼ぶ */
export const combineSyncFeatures = (features: readonly SyncFeatureEntry[]) => ({
  collect: (): Partial<SyncPayload> =>
    Object.assign({}, ...features.map((feature) => feature.collect())),
  normalize: (partial: Partial<SyncPayload>): Partial<SyncPayload> =>
    Object.assign({}, ...features.map((feature) => feature.normalize(partial))),
  save: (
    normalized: Partial<SyncPayload>,
    partial: Partial<SyncPayload>,
  ): void => features.forEach((feature) => feature.save(normalized, partial)),
  hasLocal: (data: SyncPayload): boolean =>
    features.some((feature) => feature.hasLocal(data)),
});
