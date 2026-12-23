import { getSignedInUser } from "@/lib/firebase";
import { isPermissionDenied } from "@/lib/firestoreDirectWrite";
import {
  OPERATION_TIMEOUT_MS,
  TimeoutError,
  withTimeout,
} from "@/lib/withTimeout";
import { generateApiKey, hashApiKey } from "./apiKeyGenerator";
import {
  deleteApiKeyHashes,
  listApiKeyHashes,
  replaceApiKeyHash,
} from "./apiKeyRepository";

/** 発行・失効の要求を送ったが、サーバーで終わったか確かめられなかった */
export class ApiKeyOutcomeUnknownError extends Error {
  constructor(cause: unknown) {
    super("api key outcome unknown", { cause });
    this.name = "ApiKeyOutcomeUnknownError";
  }
}

type KeyChange<T> = {
  /** 書き込みの前の準備。失敗しても何も変わっていない */
  prepare: () => Promise<T>;
  write: (prepared: T) => Promise<void>;
  /** 書き込みに失敗したとき、今のキーの一覧から、実は終わっていたかを判定する */
  isDone: (hashes: string[], prepared: T) => boolean;
};

/**
 * キーの変更を、時間の上限を付けて行う。
 * 書き込みは応答だけが失われることがあるので、失敗したらサーバーの一覧で確かめる。
 * 確かめられなければ ApiKeyOutcomeUnknownError を投げる。
 */
const changeKeys = async <T>(
  uid: string,
  { prepare, write, isDone }: KeyChange<T>,
  signal: AbortSignal,
  onWriteStart: () => void,
): Promise<T> => {
  const prepared = await prepare();
  signal.throwIfAborted();
  onWriteStart();
  try {
    await write(prepared);
  } catch (error) {
    const hashes = await listApiKeyHashes(uid).catch(() => null);
    if (hashes && isDone(hashes, prepared)) return prepared;
    throw isPermissionDenied(error)
      ? error
      : new ApiKeyOutcomeUnknownError(error);
  }
  return prepared;
};

const runKeyChange = async <T>(
  createChange: (uid: string) => KeyChange<T>,
): Promise<T> => {
  let hasStartedWriting = false;
  try {
    return await withTimeout(
      async (signal) => {
        const { uid } = await getSignedInUser();
        return changeKeys(uid, createChange(uid), signal, () => {
          hasStartedWriting = true;
        });
      },
      OPERATION_TIMEOUT_MS,
      "api key operation timed out",
    );
  } catch (error) {
    // 書き込みの途中で時間切れになったときも、後から終わることがある
    throw hasStartedWriting && error instanceof TimeoutError
      ? new ApiKeyOutcomeUnknownError(error)
      : error;
  }
};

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
