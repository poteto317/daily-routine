import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import {
  useAuthStateChangedHandler,
  type UseAuthSyncParams,
} from "./useAuthStateChangedHandler";
import { useAuthSyncSubscription } from "./useAuthSyncSubscription";

export type UseAuthSyncArgs = UseAuthSyncParams & {
  deps: AuthSyncDeps;
};

export const useAuthSync = ({
  setUser,
  setIsAdmin,
  setLoading,
  setIsAdminLoading,
  deps,
}: UseAuthSyncArgs) => {
  const handleAuthStateChanged = useAuthStateChangedHandler({
    setUser,
    setIsAdmin,
    setLoading,
    setIsAdminLoading,
    deps,
  });

  useAuthSyncSubscription({
    handleAuthStateChanged,
    setLoading,
    setIsAdminLoading,
    deps,
  });
};
