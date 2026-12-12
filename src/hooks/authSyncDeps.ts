import type { Routine } from "@/types/routine";

/** 認証同期が features から受け取る操作 */
export type AuthSyncDeps = {
  isLocalAuthEnabled: boolean;
  checkIsAdmin: (uid: string) => Promise<boolean>;
  ensureAccountRecord: (
    uid: string,
    email: string | null,
    isAnonymous: boolean,
  ) => Promise<void>;
  getNotificationBootstrapRoutines: (uid: string) => Routine[] | null;
  syncRoutinesToFirebase: (
    routines: Routine[],
    functionsUrl: string,
    uid: string,
  ) => Promise<boolean>;
};
