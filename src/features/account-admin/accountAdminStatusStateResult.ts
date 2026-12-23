import type { Dispatch, SetStateAction } from "react";

type CreateAccountAdminStatusStateResultArgs = {
  error: string | null;
  isAdmin: boolean;
  loading: boolean;
  refreshing: boolean;
  setError: Dispatch<SetStateAction<string | null>>;
  setIsAdmin: Dispatch<SetStateAction<boolean>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setRefreshing: Dispatch<SetStateAction<boolean>>;
};

export const createAccountAdminStatusStateResult = ({
  error,
  isAdmin,
  loading,
  refreshing,
  setError,
  setIsAdmin,
  setLoading,
  setRefreshing,
}: CreateAccountAdminStatusStateResultArgs) => {
  return {
    error,
    isAdmin,
    loading,
    refreshing,
    setError,
    setIsAdmin,
    setLoading,
    setRefreshing,
  };
};
