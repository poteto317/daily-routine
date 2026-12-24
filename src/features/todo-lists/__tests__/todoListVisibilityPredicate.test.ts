import { createList } from "./todoFixtures";
import { isTodoListVisible } from "../todoListVisibilityPredicate";

describe("isTodoListVisible", () => {
  it("isHidden が未設定のリストは visible を返す", () => {
    expect(isTodoListVisible(createList())).toBe(true);
  });

  it("isHidden が false のリストは visible を返す", () => {
    expect(isTodoListVisible(createList({ isHidden: false }))).toBe(true);
  });

  it("isHidden が true のリストは visible を返さない", () => {
    expect(isTodoListVisible(createList({ isHidden: true }))).toBe(false);
  });
});
