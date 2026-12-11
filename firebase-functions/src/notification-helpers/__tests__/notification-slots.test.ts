/** @jest-environment node */
import {
  buildNotificationSlots,
  formatNotificationSlot,
} from "../notification-slots";
import type { Routine } from "../../types";

const makeRoutine = (overrides: Partial<Routine> = {}): Routine => ({
  id: "r1",
  title: "t",
  startTime: "09:05",
  daysOfWeek: [1],
  isActive: true,
  ...overrides,
});

describe("notification-slots", () => {
  it("formatNotificationSlot はゼロ埋め HH:MM", () => {
    expect(formatNotificationSlot(9, 5)).toBe("09:05");
    expect(formatNotificationSlot(0, 10)).toBe("00:10");
  });

  it("buildNotificationSlots は加算・日跨ぎ・重複をリテラルで一意化", () => {
    const routines = [
      makeRoutine({
        id: "a",
        startTime: "09:50",
        notificationMinutes: 15,
      }),
      makeRoutine({
        id: "b",
        startTime: "23:50",
        notificationMinutes: 20,
      }),
      makeRoutine({
        id: "c",
        startTime: "09:50",
        notificationMinutes: 15,
      }),
    ];
    expect(buildNotificationSlots(routines)).toEqual(["00:10", "10:05"]);
  });
});
