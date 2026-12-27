"use client";

import { createContext, useContext, type ReactNode } from "react";
import { AppUpdateNotifier } from "./AppUpdateNotifier";
import type { VersionCheckStatus } from "./types";
import { useAppUpdate } from "./useAppUpdate";

type AppVersion = {
  currentVersion: string;
  checkStatus: VersionCheckStatus;
  checkForUpdates: () => Promise<void>;
};

const AppVersionContext = createContext<AppVersion>({
  currentVersion: "",
  checkStatus: "unchecked",
  checkForUpdates: async () => {},
});

export const useAppVersion = () => useContext(AppVersionContext);

/** 設定と更新の知らせで、確認結果と確認中の通信を共有する。 */
export const AppUpdateProvider = ({
  currentVersion,
  children,
}: {
  currentVersion: string;
  children: ReactNode;
}) => {
  const { checkStatus, checkForUpdates, status, update, dismiss } =
    useAppUpdate(currentVersion);

  return (
    <AppVersionContext.Provider
      value={{ currentVersion, checkStatus, checkForUpdates }}
    >
      {/* 後ろの ClientProviders にある保存失敗のバナーを手前に出す。 */}
      <AppUpdateNotifier status={status} update={update} dismiss={dismiss} />
      {children}
    </AppVersionContext.Provider>
  );
};
