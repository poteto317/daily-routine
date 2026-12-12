"use client";

import { useCallback } from "react";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";
import { scheduleRoutineNotificationsIfPermitted } from "./routineNotificationScheduling";

export const useRoutineNotificationScheduling = (
  deps: RoutineNotificationDeps,
) => {
  return useCallback(async () => {
    await scheduleRoutineNotificationsIfPermitted(deps);
  }, [deps]);
};
