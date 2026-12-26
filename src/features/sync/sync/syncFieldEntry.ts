import type { SyncFeatureEntry } from "./syncFeature";
import type { SyncPayload } from "./types";

type SyncFieldKey = keyof SyncPayload;

/**
 * 配列長、またはオブジェクトのキー数で「手元にデータがある」を判定する単一フィールド。
 * settings・dailyProgress・家計簿のように契約が違うものは個別のエントリにする。
 */
export const syncFieldEntry = <K extends SyncFieldKey>(options: {
  key: K;
  storageKey: string;
  kind: "array" | "record";
  read: () => SyncPayload[K];
  write: (value: SyncPayload[K]) => void;
  collectForTransfer?: () => Record<string, unknown>;
}): SyncFeatureEntry => {
  const { key, storageKey, kind, read, write, collectForTransfer } = options;

  return {
    payloadKeys: [key],
    storageKeys: [storageKey],
    collect: () => ({ [key]: read() }),
    // リモートに無いフィールドは、その機能を知らない古い端末がアップロードした可能性がある。
    // 空で埋めるとローカルのデータを消すので、欠損と null はローカルの値を保つ。
    // 明示された空は、利用者が全部消した結果としてそのまま使う
    normalize: (partial) => ({ [key]: partial[key] ?? read() }),
    save: (normalized) => {
      write(normalized[key] as SyncPayload[K]);
    },
    hasLocal: (data) => {
      const value = data[key];
      if (kind === "array") {
        return (value as readonly unknown[]).length > 0;
      }
      return Object.keys(value as object).length > 0;
    },
    ...(collectForTransfer ? { collectForTransfer } : {}),
  };
};
