import { createCompletedRoutine } from "../../__tests__/routineFixtures";
import {
  assignSortOrder,
  createRoutinesForBatchInput,
  createRoutinesForSingleInput,
} from "../routineStateModel";

const baseRoutine = createCompletedRoutine();

describe("routineStateModel mutations", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const setupGeneratedValues = () => {
    let uuidCounter = 0;
    jest
      .spyOn(crypto, "randomUUID")
      .mockImplementation(
        () => `uuid-${++uuidCounter}` as ReturnType<typeof crypto.randomUUID>,
      );
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T00:00:00.000Z"));
  };

  const generatedFields = {
    isCompleted: false,
    createdAt: "2026-03-07T00:00:00.000Z",
    updatedAt: "2026-03-07T00:00:00.000Z",
  };

  const createInput = (daysOfWeek: number[]) => ({
    title: "新規",
    startTime: "09:00",
    duration: 20,
    category: "work" as const,
    daysOfWeek,
    isCompleted: true,
  });

  it("単体の作成は、グループIDを先に作り、曜日の順に続きの並び順を付ける", () => {
    setupGeneratedValues();
    const input = { ...createInput([3, 1]), sortOrder: 99 };

    expect(
      createRoutinesForSingleInput([{ ...baseRoutine, sortOrder: 4 }], input),
    ).toEqual([
      {
        ...input,
        ...generatedFields,
        id: "uuid-2",
        groupId: "uuid-1",
        daysOfWeek: [3],
        sortOrder: 5,
      },
      {
        ...input,
        ...generatedFields,
        id: "uuid-3",
        groupId: "uuid-1",
        daysOfWeek: [1],
        sortOrder: 6,
      },
    ]);
  });

  it("一括の作成は、入力ごとにグループIDを作り、並び順を入力をまたいで続ける", () => {
    setupGeneratedValues();
    const first = createInput([3, 1]);
    const second = createInput([7]);

    expect(
      createRoutinesForBatchInput(
        [{ ...baseRoutine, sortOrder: 4 }],
        [first, second],
      ),
    ).toEqual([
      {
        ...first,
        ...generatedFields,
        id: "uuid-2",
        groupId: "uuid-1",
        daysOfWeek: [3],
        sortOrder: 5,
      },
      {
        ...first,
        ...generatedFields,
        id: "uuid-3",
        groupId: "uuid-1",
        daysOfWeek: [1],
        sortOrder: 6,
      },
      {
        ...second,
        ...generatedFields,
        id: "uuid-5",
        groupId: "uuid-4",
        daysOfWeek: [7],
        sortOrder: 7,
      },
    ]);
  });

  it("単体の作成は、曜日が空なら 1 件も作らない", () => {
    expect(
      createRoutinesForSingleInput([], { ...createInput([]), sortOrder: 0 }),
    ).toEqual([]);
  });

  it("createRoutinesForSingleInputは曜日ごと作成", () => {
    const created = createRoutinesForSingleInput([], {
      title: "新規",
      startTime: "09:00",
      duration: 20,
      category: "work",
      daysOfWeek: [1, 2],
      isCompleted: false,
      sortOrder: 0,
    });
    expect(created).toHaveLength(2);
    expect(created[0]?.groupId).toBe(created[1]?.groupId);
  });

  it("createRoutinesForBatchInputは空daysOfWeekを平日に補完", () => {
    const created = createRoutinesForBatchInput(
      [],
      [
        {
          title: "バッチ",
          startTime: "10:00",
          duration: 15,
          category: "study",
          daysOfWeek: [],
          isCompleted: false,
        },
      ],
    );
    expect(created).toHaveLength(5);
    expect(created.map((item) => item.daysOfWeek[0])).toEqual([1, 2, 3, 4, 5]);
  });

  it("assignSortOrderは配列順に振り直す", () => {
    const reordered = assignSortOrder([
      { ...baseRoutine, id: "b", sortOrder: 99 },
      { ...baseRoutine, id: "a", sortOrder: 42 },
    ]);
    expect(reordered[0]?.sortOrder).toBe(0);
    expect(reordered[1]?.sortOrder).toBe(1);
  });
});
