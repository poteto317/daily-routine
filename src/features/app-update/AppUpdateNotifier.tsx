"use client";

import { AppUpdateBanner } from "./AppUpdateBanner";
import { AppUpdateProgressDialog } from "./AppUpdateProgressDialog";
import type { AppUpdateStatus } from "./types";

type AppUpdateNotifierProps = {
  status: AppUpdateStatus;
  update: () => void;
  dismiss: () => void;
};

/** 新しい版の知らせを出すかどうかを決める。アプリ全体で 1 つだけ置く。 */
export const AppUpdateNotifier = ({
  status,
  update,
  dismiss,
}: AppUpdateNotifierProps) => {
  if (status === "idle") return null;
  if (status === "updating") return <AppUpdateProgressDialog />;

  return (
    <AppUpdateBanner
      status={status}
      onUpdate={() => void update()}
      onDismiss={dismiss}
    />
  );
};
