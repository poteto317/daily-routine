import type { Firestore, DocumentData } from "../../adminSdk";
/** @jest-environment node */
jest.mock("../notification-delivery", () => ({
  sendRoutineNotification: jest.fn().mockResolvedValue(true),
}));

import { HOLIDAY_DAY_VALUE } from "../../constants";
import type { NotificationContext } from "../../date-utils";
import type { Routine } from "../../types";
import { sendRoutineNotification } from "../notification-delivery";
import { processUserNotifications } from "../process-user-notifications";
import { processNotificationSubscriptions } from "../subscriptions-processor";

const mockedSend = jest.mocked(sendRoutineNotification);
const db = {} as Firestore;

/** 2026-10-30（金）09:00 の平日 */
const CONTEXT: NotificationContext = {
  currentHour: 9,
  currentMinute: 0,
  currentDayOfWeek: 5,
  isHoliday: false,
  todayStr: "2026-10-30",
};

const makeRoutine = (overrides: Partial<Routine> = {}): Routine => ({
  id: "routine-1",
  title: "朝の運動",
  startTime: "09:00",
  daysOfWeek: [1, 2, 3, 4, 5],
  isActive: true,
  ...overrides,
});

const sentRoutineIds = () =>
  mockedSend.mock.calls.map(([, routine]) => routine.id);

describe("processUserNotifications", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("曜日と通知時刻が一致するルーティンだけ送信する", async () => {
    const routines = [
      makeRoutine({ id: "match" }),
      makeRoutine({ id: "other-time", startTime: "09:01" }),
      makeRoutine({ id: "other-day", daysOfWeek: [0, 6] }),
    ];

    await processUserNotifications({
      userData: { fcmToken: "tok", routines },
      db,
      ...CONTEXT,
    });

    expect(sentRoutineIds()).toEqual(["match"]);
    expect(mockedSend).toHaveBeenCalledWith(
      "tok",
      routines[0],
      db,
      CONTEXT.todayStr,
    );
  });

  it("notificationMinutes を加味した時刻で判定する", async () => {
    const routines = [
      makeRoutine({
        id: "delayed",
        startTime: "08:45",
        notificationMinutes: 15,
      }),
      makeRoutine({ id: "start-only", startTime: "08:45" }),
    ];

    await processUserNotifications({
      userData: { fcmToken: "tok", routines },
      db,
      ...CONTEXT,
    });

    expect(sentRoutineIds()).toEqual(["delayed"]);
  });

  it("時だけ・分だけ一致しても送信しない", async () => {
    const routines = [
      makeRoutine({ id: "hour-only", startTime: "09:30" }),
      makeRoutine({ id: "minute-only", startTime: "10:00" }),
    ];

    await processUserNotifications({
      userData: { fcmToken: "tok", routines },
      db,
      ...CONTEXT,
    });

    expect(mockedSend).not.toHaveBeenCalled();
  });

  it("祝日は祝日指定のあるルーティンだけ送信する", async () => {
    const routines = [
      makeRoutine({ id: "weekday" }),
      makeRoutine({ id: "holiday", daysOfWeek: [HOLIDAY_DAY_VALUE] }),
    ];

    await processUserNotifications({
      userData: { fcmToken: "tok", routines },
      db,
      ...CONTEXT,
      isHoliday: true,
    });

    expect(sentRoutineIds()).toEqual(["holiday"]);
  });

  it("トークンかルーティンが無いユーザーは何もしない", async () => {
    await processUserNotifications({
      userData: { routines: [makeRoutine()] },
      db,
      ...CONTEXT,
    });
    await processUserNotifications({
      userData: { fcmToken: "tok", routines: [] },
      db,
      ...CONTEXT,
    });

    expect(mockedSend).not.toHaveBeenCalled();
  });
});

describe("processNotificationSubscriptions", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  const makeDb = (matchedUsers: DocumentData[], allUsers?: DocumentData[]) => {
    const whereGet = jest.fn().mockResolvedValue({
      docs: matchedUsers.map((data) => ({ data: () => data })),
    });
    const collectionGet = jest.fn().mockResolvedValue({
      docs: (allUsers ?? matchedUsers).map((data) => ({ data: () => data })),
    });
    const where = jest.fn(() => ({ get: whereGet }));
    const collection = jest.fn(() => ({
      where,
      get: collectionGet,
    }));
    return {
      db: { collection } as unknown as Firestore,
      collection,
      where,
      whereGet,
      collectionGet,
    };
  };

  it("notificationSlots の array-contains で該当登録だけ通知する", async () => {
    const { db: usersDb, collection, where, collectionGet } = makeDb([
      { fcmToken: "tok-a", routines: [makeRoutine({ id: "a" })] },
      { fcmToken: "tok-b", routines: [makeRoutine({ id: "b" })] },
    ]);

    await processNotificationSubscriptions(usersDb, CONTEXT);

    expect(collection.mock.calls).toEqual([["notificationSubscriptions"]]);
    expect(where).toHaveBeenCalledWith(
      "notificationSlots",
      "array-contains",
      "09:00",
    );
    expect(collectionGet).not.toHaveBeenCalled();
    expect(mockedSend.mock.calls.map(([token]) => token)).toEqual([
      "tok-a",
      "tok-b",
    ]);
  });

  it("不正な登録を飛ばし、後続の正常な登録まで通知する", async () => {
    const { db: usersDb } = makeDb([
      { fcmToken: "tok-a", routines: [makeRoutine({ id: "a" })] },
      { fcmToken: "tok-invalid", routines: [makeRoutine(), null] },
      {
        fcmToken: "tok-b",
        routines: [makeRoutine({ id: "b", holidayMode: "include" })],
      },
    ]);

    await processNotificationSubscriptions(usersDb, CONTEXT);

    expect(sentRoutineIds()).toEqual(["a", "b"]);
  });

  it("where が空なら送信せず collection.get もしない", async () => {
    const { db: usersDb, collectionGet } = makeDb(
      [],
      [{ fcmToken: "tok-other", routines: [makeRoutine({ id: "other" })] }],
    );

    await processNotificationSubscriptions(usersDb, CONTEXT);

    expect(mockedSend).not.toHaveBeenCalled();
    expect(collectionGet).not.toHaveBeenCalled();
  });

  it("スロット一致ドキュメントでも別時刻の routine は送らない", async () => {
    const { db: usersDb } = makeDb([
      {
        fcmToken: "tok",
        routines: [
          makeRoutine({ id: "match" }),
          makeRoutine({ id: "other-time", startTime: "10:00" }),
        ],
      },
    ]);

    await processNotificationSubscriptions(usersDb, CONTEXT);

    expect(sentRoutineIds()).toEqual(["match"]);
  });

  it("ユーザーがいなければ送信しない", async () => {
    const { db: usersDb } = makeDb([]);

    await processNotificationSubscriptions(usersDb, CONTEXT);

    expect(mockedSend).not.toHaveBeenCalled();
  });
});
