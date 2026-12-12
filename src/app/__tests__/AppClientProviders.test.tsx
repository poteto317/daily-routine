import { render } from "@testing-library/react";
import {
  createNotificationSchedules,
  hasNotificationPermission,
  scheduleNotifications,
} from "@/features/notification";
import { getRoutines } from "@/lib/storage";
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

import { AppClientProviders } from "../AppClientProviders";

describe("AppClientProviders", () => {
  it("通知の実関数を ClientProviders へ渡す", () => {
    render(
      <AppClientProviders>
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
});
