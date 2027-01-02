import { buildItemDeletedMessage } from "../todoListDetailDeletedMessage";

describe("todoListDetailDeletedMessage", () => {
  describe("buildItemDeletedMessage", () => {
    it("{title} をアイテム名に置換してメッセージを返す", () => {
      expect(buildItemDeletedMessage("朝のランニング")).toBe(
        "「朝のランニング」を削除しました",
      );
    });

    it("置換の特殊な文字を含むタイトルもそのまま入る", () => {
      expect(buildItemDeletedMessage("A$&B$'C")).toBe(
        "「A$&B$'C」を削除しました",
      );
    });

    it("空文字のタイトルでもメッセージを組み立てる", () => {
      expect(buildItemDeletedMessage("")).toBe("「」を削除しました");
    });
  });
});
