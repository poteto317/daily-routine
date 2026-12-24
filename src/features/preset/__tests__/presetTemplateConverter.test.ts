import { createRoutine } from "./presetFixtures";
import { buildRoutineTemplatesFromRoutines } from "../presetTemplateConverter";

describe("buildRoutineTemplatesFromRoutines", () => {
  it("ルーティンからテンプレート配列を生成する", () => {
    expect(buildRoutineTemplatesFromRoutines([createRoutine()])).toEqual([
      {
        title: "朝食",
        startTime: "07:00",
        duration: 30,
        category: "life",
        description: undefined,
        notificationMinutes: undefined,
      },
    ]);
  });

  it("テンプレートにid・daysOfWeekなど雛形に不要なフィールドを含めない", () => {
    const [templateItem] = buildRoutineTemplatesFromRoutines([createRoutine()]);

    expect(templateItem).not.toHaveProperty("id");
    expect(templateItem).not.toHaveProperty("daysOfWeek");
    expect(templateItem).not.toHaveProperty("sortOrder");
    expect(templateItem).not.toHaveProperty("isCompleted");
  });

  it("description・notificationMinutesは指定があれば引き継ぐ", () => {
    const [templateItem] = buildRoutineTemplatesFromRoutines([
      createRoutine({ description: "メモ", notificationMinutes: 10 }),
    ]);

    expect(templateItem.description).toBe("メモ");
    expect(templateItem.notificationMinutes).toBe(10);
  });

  it("空配列なら空配列を返す", () => {
    expect(buildRoutineTemplatesFromRoutines([])).toEqual([]);
  });
});
