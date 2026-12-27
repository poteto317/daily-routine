import { render, screen } from "@testing-library/react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { getRoutines } from "@/lib/storage";
import { useAppVersion } from "@/features/app-update";
import { ClientProviders } from "@/components/ClientProviders";

jest.mock("@/features/notification", () => ({
  hasNotificationPermission: jest.fn(),
  createNotificationSchedules: jest.fn(),
  scheduleNotifications: jest.fn(),
}));

jest.mock("@/lib/storage", () => ({
  getRoutines: jest.fn(),
}));

jest.mock("@/components/ClientProviders", () => ({
  ClientProviders: jest.fn(({ children }) => children),
}));

jest.mock("@/features/app-update/versionApi", () => ({
  fetchLatestVersion: jest.fn(async () => "v2"),
}));

import { AppClientProviders } from "../AppClientProviders";

const VersionProbe = () => {
  const { currentVersion, checkStatus } = useAppVersion();
  return (
    <p>
      {currentVersion} / {checkStatus}
    </p>
  );
};

describe("AppClientProviders", () => {
  it("通知の実関数を ClientProviders へ渡す", () => {
    render(
      <AppClientProviders appVersion="">
        <p>child</p>
      </AppClientProviders>,
    );

    const deps = (ClientProviders as unknown as jest.Mock).mock.calls[0][0]
      .notificationDeps;
    expect(deps.hasNotificationPermission).toBe(hasNotificationPermission);
    expect(deps.createNotificationSchedules).toBe(createNotificationSchedules);
    expect(deps.scheduleNotifications).toBe(scheduleNotifications);
    expect(deps.getRoutines).toBe(getRoutines);
  });

  it("表示中の版と判定を子へ渡し、保存失敗のバナーが手前になるよう更新の知らせを先に置く", async () => {
    render(
      <AppClientProviders appVersion="v1">
        <VersionProbe />
      </AppClientProviders>,
    );

    const child = await screen.findByText("v1 / available");
    expect(
      screen
        .getByText(/新しいバージョンがあります/)
        .compareDocumentPosition(child),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
