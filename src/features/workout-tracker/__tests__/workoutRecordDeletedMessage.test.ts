import { buildWorkoutRecordDeletedMessage } from "../workoutRecordDeletedMessage";

describe("buildWorkoutRecordDeletedMessage", () => {
  // 2 件目は、置換の特殊な文字を含む種目名
  it.each(["ベンチプレス", "A$&B$'C"])(
    "種目名 %s をそのまま埋め込む",
    (name) => {
      expect(buildWorkoutRecordDeletedMessage(name)).toBe(
        `「${name}」の記録を削除しました`,
      );
    },
  );
});
