import { hasRegisteredLocalSyncData } from "../sync/featureRegistry";
import { createDeviceId } from "../sync/localDataHelpers";
import {
  budgetCategoryFixture,
  budgetExpenseItemFixture,
  budgetIncomeItemFixture,
  createSyncPayloadFixture,
  routineFixture,
  todoCategoryFixture,
} from "./sync.test.fixtures";

const emptyData = createSyncPayloadFixture();

describe("createDeviceId", () => {
  it("device- に続けて、時刻と乱数の英数字を付ける", () => {
    jest.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    jest.spyOn(Math, "random").mockReturnValue(0.123456789);

    expect(createDeviceId()).toBe("device-1700000000000-4fzzzxjyl");

    jest.restoreAllMocks();
  });
});

describe("hasRegisteredLocalSyncData", () => {
  it("全て空の場合はfalseを返す", () => {
    expect(hasRegisteredLocalSyncData(emptyData)).toBe(false);
  });

  it("budgetCategoriesが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        budgetCategories: [budgetCategoryFixture],
      }),
    ).toBe(true);
  });

  it("weeklyLogHistoryが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        weeklyLogHistory: {
          "2026-11-02": {
            id: "w",
            weekStart: "2026-11-02",
            content: "c",
            createdAt: "x",
            updatedAt: "x",
          },
        },
      }),
    ).toBe(true);
  });

  it("routinesが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        routines: [routineFixture],
      }),
    ).toBe(true);
  });

  it("todoCategoriesが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        todoCategories: [todoCategoryFixture],
      }),
    ).toBe(true);
  });

  it("dailyProgressがあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        dailyProgress: {
          date: "2026-12-12",
          completedRoutineIds: ["r1"],
          lastResetTime: "2026-12-12T00:00:00.000Z",
        },
      }),
    ).toBe(true);
  });

  it("budgetのexpensesが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        budgetData: {
          expenses: {
            "2026-12": [
              {
                id: "e1",
                date: "2026-12-12",
                amount: 1200,
                createdAt: "2026-12-12T00:00:00.000Z",
              },
            ],
          },
        },
      }),
    ).toBe(true);
  });

  it("budgetIncomeItemsが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        budgetIncomeItems: [budgetIncomeItemFixture],
      }),
    ).toBe(true);
  });

  it("budgetExpenseItemsが1件でもあればtrueを返す", () => {
    expect(
      hasRegisteredLocalSyncData({
        ...emptyData,
        budgetExpenseItems: [budgetExpenseItemFixture],
      }),
    ).toBe(true);
  });
});
