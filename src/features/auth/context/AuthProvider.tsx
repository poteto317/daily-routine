"use client";

import React, { useState } from "react";
import { type User } from "firebase/auth";
// runDateKeyMigrationOnce より前に meal / weight を登録する
import "@/features/sync/sync/dateKeyMigrationRegistration";
import { isFirebaseConfigured } from "@/lib/firebase";
import { useAuthSync } from "@/hooks/useAuthSync";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import { isLocalAuthEnabled } from "@/features/auth/storage";
import { getNotificationBootstrapRoutines } from "@/features/routine/storageRoutinesCore";
import { syncRoutinesToFirebase } from "@/features/routine/helpersSync";
import { AuthContext } from "./AuthContextInstance";
import { useAuthActions } from "./useAuthActions";

const loadAccountService = () =>
  import(
    /* webpackChunkName: "home-cloud" */ "@/features/account-admin/accountService"
  );

const authSyncDeps: AuthSyncDeps = {
  isLocalAuthEnabled,
  checkIsAdmin: async (uid) =>
    isFirebaseConfigured && (await loadAccountService()).checkIsAdmin(uid),
  ensureAccountRecord: async (...args) => {
    if (isFirebaseConfigured)
      await (await loadAccountService()).ensureAccountRecord(...args);
  },
  getNotificationBootstrapRoutines,
  syncRoutinesToFirebase,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [provisionalUid, setProvisionalUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdminLoading, setIsAdminLoading] = useState(true);

  useAuthSync({
    setUser,
    setIsAdmin,
    setLoading,
    setIsAdminLoading,
    setProvisionalUid,
    deps: authSyncDeps,
  });

  const actions = useAuthActions();

  const value = {
    user,
    loading,
    provisionalUid,
    isAdmin,
    isAdminLoading,
    ...actions,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
