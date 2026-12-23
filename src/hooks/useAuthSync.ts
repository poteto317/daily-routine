import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import {
  useAuthStateChangedHandler,
  type UseAuthSyncParams,
} from "./useAuthStateChangedHandler";
import { useAuthSyncSubscription } from "./useAuthSyncSubscription";

type UseAuthSyncArgs = UseAuthSyncParams & {
  deps: AuthSyncDeps;
};

export const useAuthSync = ({
  setUser,
  setIsAdmin,
  setLoading,
  setIsAdminLoading,
  setProvisionalUid,
  deps,
}: UseAuthSyncArgs) => {
  const handleAuthStateChanged = useAuthStateChangedHandler({
    setUser,
    setIsAdmin,
    setLoading,
    setIsAdminLoading,
    setProvisionalUid,
    deps,
  });

  useAuthSyncSubscription({
    handleAuthStateChanged,
    setLoading,
    setIsAdminLoading,
    setProvisionalUid,
    deps,
  });
};
