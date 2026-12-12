"use client";

import React, { useState } from "react";
import { type User } from "firebase/auth";
// runDateKeyMigrationOnce より前に meal / weight を登録する
import "@/features/sync/sync/dateKeyMigrationRegistration";
import { useAuthSync } from "@/hooks/useAuthSync";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import { isLocalAuthEnabled } from "@/features/auth/storage";
import {
  checkIsAdmin,
  ensureAccountRecord,
} from "@/features/account-admin/accountService";
import { getNotificationBootstrapRoutines } from "@/features/routine/storageRoutinesCore";
import { syncRoutinesToFirebase } from "@/features/routine/helpersSync";
import { AuthContext } from "./AuthContextInstance";
import { useAuthActions } from "./useAuthActions";

const authSyncDeps: AuthSyncDeps = {
  isLocalAuthEnabled,
  checkIsAdmin,
  ensureAccountRecord,
  getNotificationBootstrapRoutines,
  syncRoutinesToFirebase,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdminLoading, setIsAdminLoading] = useState(true);

  useAuthSync({
    setUser,
    setIsAdmin,
    setLoading,
    setIsAdminLoading,
    deps: authSyncDeps,
  });

  const actions = useAuthActions();

  const value = {
    user,
    loading,
    isAdmin,
    isAdminLoading,
    ...actions,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
