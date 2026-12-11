import type { SyncPayload } from "./types";

/**
 * 同期対象 1 機能分のアダプタ。
 *
 * collect / normalize / save / hasLocal は機能ごとに契約が違う。
 * 転送の restore はここへ載せない（進捗は履歴も書き、設定はマージしない）。
 */
export type SyncFeatureEntry = {
  /** SyncPayload 上のフィールド名。複数フィールドを 1 機能が持つことがある */
  payloadKeys: readonly (keyof SyncPayload)[];
  /** この機能が同期で読み書きする localStorage キー。移行専用キーは含めない */
  storageKeys: readonly string[];
  collect: () => Partial<SyncPayload>;
  /** 欠損はローカル維持。ローカルの読み出しは関数内の getter に置く */
  normalize: (partial: Partial<SyncPayload>) => Partial<SyncPayload>;
  /**
   * 正規化済みフィールドを保存する。
   * dailyProgress は partial が truthy のときだけ保存し、履歴は書かない。
   */
  save: (
    normalized: Partial<SyncPayload>,
    partial: Partial<SyncPayload>,
  ) => void;
  /** 収集済みデータに、この機能の同期対象があるか。settings は常に false */
  hasLocal: (data: SyncPayload) => boolean;
  /**
   * データ転送の書き出し。省略時は collect() のキーをそのまま使う。
   * 進捗・履歴は JSON の別名と、進捗 null の非書き出しをここで行う。
   */
  collectForTransfer?: () => Record<string, unknown>;
};
