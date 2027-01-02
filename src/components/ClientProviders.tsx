"use client";

import type { ReactNode } from "react";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";
import { usePWAInstaller } from "@/hooks/usePWAInstaller";
import { useThemeEffect } from "@/hooks/useThemeEffect";
import { StorageWriteFailureNotifier } from "./StorageWriteFailureNotifier";
import { UndoToast } from "./UndoToast";

type ClientProvidersProps = {
  children: ReactNode;
  notificationDeps: RoutineNotificationDeps;
};

export const ClientProviders = ({
  children,
  notificationDeps,
}: ClientProvidersProps) => {
  useThemeEffect();
  usePWAInstaller(notificationDeps);

  return (
    <>
      <StorageWriteFailureNotifier />
      <UndoToast />
      {children}
    </>
  );
};
