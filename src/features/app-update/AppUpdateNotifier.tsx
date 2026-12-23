"use client";

import { AppUpdateBanner } from "./AppUpdateBanner";
import { AppUpdateProgressDialog } from "./AppUpdateProgressDialog";
import { useAppUpdate } from "./useAppUpdate";

type AppUpdateNotifierProps = {
  /** 表示中の HTML を作ったビルドの ID */
  currentVersion: string;
};

/** 新しい版の知らせを出すかどうかを決める。アプリ全体で 1 つだけ置く。 */
export const AppUpdateNotifier = ({
  currentVersion,
}: AppUpdateNotifierProps) => {
  const { status, update, dismiss } = useAppUpdate(currentVersion);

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
