import type { Dispatch, SetStateAction } from "react";
import type { Account } from "./types";

type CreateLoadAccountsActionArgs = {
  setAccounts: Dispatch<SetStateAction<Account[]>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setRefreshing: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  getAccounts: () => Promise<Account[]>;
  loadErrorMessage: string;
  /** 一覧を一度でも取得できたか。取得済みなら、一覧を出したまま読み直す */
  hasLoaded: () => boolean;
  markLoaded: () => void;
  /** この読み込みが、最後に始めたものか。後から届いた古い結果は使わない */
  isLatest: () => boolean;
  logError?: (error: unknown) => void;
};

export const createLoadAccountsAction = ({
  setAccounts,
  setLoading,
  setRefreshing,
  setError,
  getAccounts,
  loadErrorMessage,
  hasLoaded,
  markLoaded,
  isLatest,
  logError = console.error,
}: CreateLoadAccountsActionArgs) => {
  return async () => {
    try {
      if (hasLoaded()) setRefreshing(true);
      else setLoading(true);
      setError(null);
      const data = await getAccounts();
      if (isLatest()) {
        setAccounts(data);
        markLoaded();
      }
    } catch (error) {
      if (isLatest()) setError(loadErrorMessage);
      logError(error);
    } finally {
      if (isLatest()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };
};
