import { useCallback, useState } from "react";
import {
  ApiKeyOutcomeUnknownError,
  issueApiKey,
  revokeApiKeys,
} from "./apiKeyService";
import texts from "./locales/ja.json";

/** 発行直後に表示するキーと、その権限 */
export type IssuedKey = { key: string; readOnly: boolean };

type Args = {
  hasKey: boolean | null;
  /** 次に発行するキーを読み取り専用にするか */
  readOnly: boolean;
  setHasKey: (value: boolean) => void;
  setIssued: (issued: IssuedKey | null) => void;
  setError: (message: string | null) => void;
  /** 発行を開始する直前（確認ダイアログの承諾後）に呼ぶ */
  onIssueStart: () => void;
};

/** キーの発行（再発行を含む）と失効。実行中かどうかも管理する */
export const useApiKeyCommands = ({
  hasKey,
  readOnly,
  setHasKey,
  setIssued,
  setError,
  onIssueStart,
}: Args) => {
  const [isWorking, setIsWorking] = useState(false);

  /** 実行中フラグとエラー表示を管理しながら task を実行する。失敗時は errorMessage を出す */
  const run = useCallback(
    async (task: () => Promise<void>, errorMessage: string) => {
      setIsWorking(true);
      setError(null);
      try {
        await task();
      } catch (error) {
        if (error instanceof ApiKeyOutcomeUnknownError) {
          // 表示中のキーは無効になった可能性がある
          setIssued(null);
          setError(texts.errors.unknown);
        } else {
          setError(errorMessage);
        }
      } finally {
        setIsWorking(false);
      }
    },
    [setError, setIssued],
  );

  const handleIssue = useCallback(async () => {
    if (hasKey && !confirm(texts.confirmReissue)) return;
    await run(async () => {
      onIssueStart();
      setIssued({ key: await issueApiKey(readOnly), readOnly });
      setHasKey(true);
    }, texts.errors.issue);
  }, [hasKey, readOnly, run, onIssueStart, setIssued, setHasKey]);

  const handleRevoke = useCallback(async () => {
    if (!confirm(texts.confirmRevoke)) return;
    await run(async () => {
      await revokeApiKeys();
      setHasKey(false);
      setIssued(null);
    }, texts.errors.revoke);
  }, [run, setHasKey, setIssued]);

  return { isWorking, handleIssue, handleRevoke };
};
