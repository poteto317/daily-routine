"use client";

import type { ReactNode } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { LoginPage } from "./login/LoginPage";
import { useAuth } from "./context/useAuth";

export const AuthenticatedPage = ({ children }: { children: ReactNode }) => {
  const { user, loading, provisionalUid } = useAuth();

  return (
    <AuthGuard
      user={user}
      loading={loading}
      provisionalUid={provisionalUid}
      LoginPage={LoginPage}
    >
      {children}
    </AuthGuard>
  );
};
