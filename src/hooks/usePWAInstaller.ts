"use client";

import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";
import { useMessagingServiceWorkerRegistration } from "./useMessagingServiceWorkerRegistration";
import { useRoutineNotificationScheduling } from "./useRoutineNotificationScheduling";

export const usePWAInstaller = (deps: RoutineNotificationDeps) => {
  const scheduleNotifications = useRoutineNotificationScheduling(deps);
  useMessagingServiceWorkerRegistration(scheduleNotifications);
};
