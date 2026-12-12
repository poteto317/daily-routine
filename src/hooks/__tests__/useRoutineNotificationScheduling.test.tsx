import { act, renderHook } from "@testing-library/react";
import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";

jest.mock("../routineNotificationScheduling", () => ({
  scheduleRoutineNotificationsIfPermitted: jest.fn(),
}));

import { scheduleRoutineNotificationsIfPermitted } from "../routineNotificationScheduling";
import { useRoutineNotificationScheduling } from "../useRoutineNotificationScheduling";

const deps: RoutineNotificationDeps = {
  hasNotificationPermission: jest.fn(),
  getRoutines: jest.fn(),
  createNotificationSchedules: jest.fn(),
  scheduleNotifications: jest.fn(),
};

describe("useRoutineNotificationScheduling", () => {
  it("通知 scheduling action を委譲する", async () => {
    const { result } = renderHook(() => useRoutineNotificationScheduling(deps));

    await act(async () => {
      await result.current();
    });

    expect(scheduleRoutineNotificationsIfPermitted).toHaveBeenCalledWith(deps);
    const passed = (scheduleRoutineNotificationsIfPermitted as jest.Mock).mock
      .calls[0][0] as RoutineNotificationDeps;
    expect(passed.hasNotificationPermission).toBe(
      deps.hasNotificationPermission,
    );
    expect(passed.getRoutines).toBe(deps.getRoutines);
    expect(passed.createNotificationSchedules).toBe(
      deps.createNotificationSchedules,
    );
    expect(passed.scheduleNotifications).toBe(deps.scheduleNotifications);
  });
});
