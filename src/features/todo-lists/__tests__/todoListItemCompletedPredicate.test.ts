import { createItem } from "./todoFixtures";
import { isItemCompleted } from "../todoListItemCompletedPredicate";

describe("isItemCompleted", () => {
  it("isCompleted が true のアイテムは true を返す", () => {
    expect(isItemCompleted(createItem({ isCompleted: true }))).toBe(true);
  });

  it("isCompleted が false のアイテムは false を返す", () => {
    expect(isItemCompleted(createItem({ isCompleted: false }))).toBe(false);
  });
});
