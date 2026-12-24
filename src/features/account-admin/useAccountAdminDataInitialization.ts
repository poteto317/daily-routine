import type { AccountAdminInitializationParams } from "./accountAdminInitializationActions";
import { useEffect } from "react";
import { createInitAccountAdminDataAction } from "./accountAdminInitializationActions";

export const useAccountAdminDataInitialization = ({
  uid,
  checkIsAdmin,
  setIsAdmin,
  setLoading,
  loadAccounts,
}: AccountAdminInitializationParams) => {
  useEffect(() => {
    createInitAccountAdminDataAction({
      uid,
      checkIsAdmin,
      setIsAdmin,
      setLoading,
      loadAccounts,
    })();
  }, [uid, checkIsAdmin, setIsAdmin, setLoading, loadAccounts]);
};
