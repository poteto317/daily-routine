"use client";

import type { ReactNode } from "react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { getRoutines } from "@/lib/storage";
import { ClientProviders } from "@/components/ClientProviders";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";

const notificationDeps: RoutineNotificationDeps = {
  hasNotificationPermission,
  getRoutines,
  createNotificationSchedules,
  scheduleNotifications,
};

export const AppClientProviders = ({ children }: { children: ReactNode }) => {
  return (
    <ClientProviders notificationDeps={notificationDeps}>
      {children}
    </ClientProviders>
  );
};
