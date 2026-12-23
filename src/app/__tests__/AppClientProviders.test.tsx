import { render, screen } from "@testing-library/react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { getRoutines } from "@/lib/storage";
import { AppUpdateNotifier } from "@/features/app-update";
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

jest.mock("@/features/app-update", () => ({
  AppUpdateNotifier: jest.fn(() => <p>更新の知らせ</p>),
}));

import { AppClientProviders } from "../AppClientProviders";

describe("AppClientProviders", () => {
  it("通知の実関数を ClientProviders へ渡す", () => {
    render(
      <AppClientProviders appVersion="v1">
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

  it("版を更新の知らせへ渡し、保存失敗のバナーが手前になるよう先に置く", () => {
    render(
      <AppClientProviders appVersion="v1">
        <p>child</p>
      </AppClientProviders>,
    );

    expect((AppUpdateNotifier as jest.Mock).mock.calls[0][0]).toEqual({
      currentVersion: "v1",
    });
    expect(
      screen
        .getByText("更新の知らせ")
        .compareDocumentPosition(screen.getByText("child")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
