/** @jest-environment node */
import type { Request } from "firebase-functions/https";
import { isPostMethod, parseSyncRequestBody } from "../request";

const parse = (body: unknown) => parseSyncRequestBody({ body } as Request);
const token = "notification-token";
const routine = {
  id: "r1",
  title: "Title",
  startTime: "08:30",
  daysOfWeek: [0, 7],
};

it("通知に必要な項目だけを残す", () => {
  expect(
    parse({
      token,
      routines: [{ ...routine, weeklyGoal: { targetPerWeek: 3 } }],
    }),
  ).toMatchObject({ success: true, data: { token, routines: [routine] } });
  const parsed = parse({
    token,
    routines: [{ ...routine, isCompleted: false }],
  });
  expect(parsed.success && parsed.data.routines[0]).toEqual(routine);
});

it("空の通知設定を許可する", () => {
  expect(parse({ token, routines: [] }).success).toBe(true);
});

it.each([
  undefined,
  { token: "", routines: [] },
  { token, routines: [null] },
  { token, routines: [{ ...routine, id: "" }] },
  { token, routines: [{ ...routine, startTime: "25:01" }] },
  { token, routines: [{ ...routine, daysOfWeek: [9] }] },
  { token, routines: [{ ...routine, notificationMinutes: "10" }] },
  { token, routines: [{ ...routine, notificationMinutes: 15.5 }] },
  { token, routines: [{ ...routine, notificationMinutes: -1 }] },
])("不正な設定を拒否する", (body) => {
  expect(parse(body).success).toBe(false);
});

it.each(["POST", "GET", "OPTIONS", "post"])(
  "POST だけを受付対象にする",
  (method) => {
    expect(isPostMethod(method)).toBe(method === "POST");
  },
);

const shortRoutine = (index: number) => ({
  id: `r${index}`,
  title: "T",
  startTime: "08:30",
  daysOfWeek: [1] as number[],
});

it("routines が 100 件なら受け入れる", () => {
  const routines = Array.from({ length: 100 }, (_, i) => shortRoutine(i));
  expect(parse({ token, routines }).success).toBe(true);
});

it("routines が 101 件なら拒否する", () => {
  const routines = Array.from({ length: 101 }, (_, i) => shortRoutine(i));
  expect(parse({ token, routines }).success).toBe(false);
});

it("title が UTF-16 で 200 なら受け入れる", () => {
  expect(
    parse({
      token,
      routines: [{ ...shortRoutine(0), title: "a".repeat(200) }],
    }).success,
  ).toBe(true);
  expect(
    parse({
      token,
      routines: [{ ...shortRoutine(0), title: "😀".repeat(100) }],
    }).success,
  ).toBe(true);
});

it("title が UTF-16 で 201 なら拒否する", () => {
  expect(
    parse({
      token,
      routines: [{ ...shortRoutine(0), title: "a".repeat(201) }],
    }).success,
  ).toBe(false);
  expect(
    parse({
      token,
      routines: [{ ...shortRoutine(0), title: "😀".repeat(200) }],
    }).success,
  ).toBe(false);
});

it("daysOfWeek が 8 要素（0–7 各 1 回）なら受け入れる", () => {
  expect(
    parse({
      token,
      routines: [
        { ...shortRoutine(0), daysOfWeek: [0, 1, 2, 3, 4, 5, 6, 7] },
      ],
    }).success,
  ).toBe(true);
});

it("daysOfWeek が 9 要素なら拒否する", () => {
  expect(
    parse({
      token,
      routines: [
        {
          ...shortRoutine(0),
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6, 7, 0],
        },
      ],
    }).success,
  ).toBe(false);
});

it("daysOfWeek が長さ 8 以下で重複を含んでも受け入れる", () => {
  expect(
    parse({
      token,
      routines: [{ ...shortRoutine(0), daysOfWeek: [0, 0] }],
    }).success,
  ).toBe(true);
});
