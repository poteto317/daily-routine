import { renderHook } from "@testing-library/react";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";

jest.mock("../useRoutineNotificationScheduling", () => ({
  useRoutineNotificationScheduling: jest.fn(() => jest.fn()),
}));

jest.mock("../useMessagingServiceWorkerRegistration", () => ({
  useMessagingServiceWorkerRegistration: jest.fn(),
}));

import { useMessagingServiceWorkerRegistration } from "../useMessagingServiceWorkerRegistration";
import { usePWAInstaller } from "../usePWAInstaller";
import { useRoutineNotificationScheduling } from "../useRoutineNotificationScheduling";

const deps: RoutineNotificationDeps = {
  hasNotificationPermission: jest.fn(),
  getRoutines: jest.fn(),
  createNotificationSchedules: jest.fn(),
  scheduleNotifications: jest.fn(),
};

describe("usePWAInstaller", () => {
  it("registration hook と notification scheduling hook を compose する", () => {
    renderHook(() => usePWAInstaller(deps));

    expect(useRoutineNotificationScheduling).toHaveBeenCalledWith(deps);
    const passed = (useRoutineNotificationScheduling as jest.Mock).mock
      .calls[0][0] as RoutineNotificationDeps;
    expect(passed).toBe(deps);
    expect(passed.hasNotificationPermission).toBe(
      deps.hasNotificationPermission,
    );
    expect(passed.scheduleNotifications).toBe(deps.scheduleNotifications);
    expect(useMessagingServiceWorkerRegistration).toHaveBeenCalledWith(
      (useRoutineNotificationScheduling as jest.Mock).mock.results[0].value,
    );
  });
});
