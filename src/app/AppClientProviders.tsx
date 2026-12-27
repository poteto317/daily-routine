"use client";

import type { ReactNode } from "react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { AppUpdateProvider } from "@/features/app-update";
import { getRoutines } from "@/lib/storage";
import { ClientProviders } from "@/components/ClientProviders";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";

const notificationDeps: RoutineNotificationDeps = {
  hasNotificationPermission,
  getRoutines,
  createNotificationSchedules,
  scheduleNotifications,
};

type AppClientProvidersProps = {
  children: ReactNode;
  /** この HTML を作ったビルドの ID */
  appVersion: string;
};

export const AppClientProviders = ({
  children,
  appVersion,
}: AppClientProvidersProps) => {
  return (
    <AppUpdateProvider currentVersion={appVersion}>
      <ClientProviders notificationDeps={notificationDeps}>
        {children}
      </ClientProviders>
    </AppUpdateProvider>
  );
};
