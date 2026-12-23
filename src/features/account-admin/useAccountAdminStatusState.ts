import { useState } from "react";
import { createAccountAdminStatusStateResult } from "./accountAdminStatusStateResult";

export const useAccountAdminStatusState = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return createAccountAdminStatusStateResult({
    error,
    isAdmin,
    loading,
    refreshing,
    setError,
    setIsAdmin,
    setLoading,
    setRefreshing,
  });
};
