"use client";

import type { ReactNode } from "react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { AppUpdateNotifier } from "@/features/app-update";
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
    <>
      {/* ClientProviders の中の StorageWriteFailureNotifier を手前に出すため、先に置く */}
      <AppUpdateNotifier currentVersion={appVersion} />
      <ClientProviders notificationDeps={notificationDeps}>
        {children}
      </ClientProviders>
    </>
  );
};
