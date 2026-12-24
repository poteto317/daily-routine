import { getSignedInUser } from "@/lib/firebase";
import { runKeyChange } from "./runKeyChange";
import { OPERATION_TIMEOUT_MS, withTimeout } from "@/lib/withTimeout";
import { generateApiKey, hashApiKey } from "./apiKeyGenerator";
import {
  deleteApiKeyHashes,
  listApiKeyHashes,
  replaceApiKeyHash,
} from "./apiKeyRepository";

export { ApiKeyOutcomeUnknownError } from "./runKeyChange";

type PreparedKey = { key: string; hash: string; previousHashes: string[] };

/**
 * 新しいキーの保存と旧キーの削除を、1 つのトランザクションで原子的に行う。
 * 失敗したら何も変わらない（旧キーは有効なまま）。終わったか確かめられないときだけ、
 * ApiKeyOutcomeUnknownError で知らせる。
 * 戻り値の平文キーは呼び出し側が 1 回だけ表示する（保存しない）。
 */
export const issueApiKey = async (readOnly: boolean): Promise<string> => {
  const { key } = await runKeyChange<PreparedKey>((uid) => ({
    prepare: async () => {
      const key = generateApiKey();
      const hash = await hashApiKey(key);
      return { key, hash, previousHashes: await listApiKeyHashes(uid) };
    },
    write: ({ hash, previousHashes }) =>
      replaceApiKeyHash(uid, hash, previousHashes, readOnly),
    isDone: (hashes, { hash }) => hashes.includes(hash),
  }));
  return key;
};

export const revokeApiKeys = async (): Promise<void> => {
  await runKeyChange<string[]>((uid) => ({
    prepare: () => listApiKeyHashes(uid),
    write: deleteApiKeyHashes,
    isDone: (hashes) => hashes.length === 0,
  }));
};

export const hasApiKey = (): Promise<boolean> =>
  withTimeout(
    async () => {
      const user = await getSignedInUser();
      return (await listApiKeyHashes(user.uid)).length > 0;
    },
    OPERATION_TIMEOUT_MS,
    "api key presence timed out",
  );
