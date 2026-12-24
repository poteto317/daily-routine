import { createRoutine } from "./routineFixtures";
import { assignSequentialStartTimes } from "../routineReorderScheduleModel";

describe("assignSequentialStartTimes", () => {
  it("指定範囲をanchorから各ルーティンの長さで連続配置する", () => {
    const routines = [
      createRoutine("b", "19:30", 20),
      createRoutine("a", "19:00", 30),
    ];

    const result = assignSequentialStartTimes(
      routines,
      { start: 0, end: 1 },
      "19:00",
    );

    expect(result?.map(({ id, startTime }) => ({ id, startTime }))).toEqual([
      { id: "b", startTime: "19:00" },
      { id: "a", startTime: "19:20" },
    ]);
  });

  it("指定範囲外のルーティンと入力配列を変更しない", () => {
    const routines = [
      createRoutine("a", "07:00", 30),
      createRoutine("b", "08:00", 20),
      createRoutine("c", "09:00", 15),
    ];

    const result = assignSequentialStartTimes(
      routines,
      { start: 0, end: 1 },
      "07:00",
    );

    expect(result?.map((routine) => routine.startTime)).toEqual([
      "07:00",
      "07:30",
      "09:00",
    ]);
    expect(routines.map((routine) => routine.startTime)).toEqual([
      "07:00",
      "08:00",
      "09:00",
    ]);
  });

  it("後続ルーティンの開始時刻が翌日になる場合はnullを返す", () => {
    const routines = [
      createRoutine("b", "23:30", 60),
      createRoutine("a", "23:00", 30),
    ];

    expect(
      assignSequentialStartTimes(routines, { start: 0, end: 1 }, "23:00"),
    ).toBeNull();
  });
});
