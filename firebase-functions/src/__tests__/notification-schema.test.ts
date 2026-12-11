/** @jest-environment node */
import { notificationRoutine } from "../notification-schema";

const base = {
  id: "r1",
  title: "Title",
  startTime: "08:30",
  daysOfWeek: [1],
};

it("共有スキーマは title 201 文字を受け入れる", () => {
  expect(
    notificationRoutine.safeParse({
      ...base,
      title: "a".repeat(201),
    }).success,
  ).toBe(true);
});

it("共有スキーマは daysOfWeek 長さ 9 を受け入れる", () => {
  expect(
    notificationRoutine.safeParse({
      ...base,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6, 7, 0],
    }).success,
  ).toBe(true);
});

it("notificationMinutes は 0 以上の整数だけ受け入れる", () => {
  expect(
    notificationRoutine.safeParse({ ...base, notificationMinutes: 0 }).success,
  ).toBe(true);
  expect(
    notificationRoutine.safeParse({ ...base, notificationMinutes: 15 }).success,
  ).toBe(true);
  expect(
    notificationRoutine.safeParse({ ...base, notificationMinutes: 15.5 })
      .success,
  ).toBe(false);
  expect(
    notificationRoutine.safeParse({ ...base, notificationMinutes: -1 }).success,
  ).toBe(false);
});
