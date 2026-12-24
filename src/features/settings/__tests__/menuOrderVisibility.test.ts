import {
  filterVisibleMenuItems,
  isFeatureMenuHidden,
  reorderVisibleIds,
} from "../helpers/menuOrderVisibility";
import { VISIBLE_FEATURE_ITEMS } from "../state/constants";
import type { VisibleFeaturesState } from "../state/featureVisibility";

const allOn = Object.fromEntries(
  VISIBLE_FEATURE_ITEMS.map((item) => [item.key, true]),
) as VisibleFeaturesState;

describe("isFeatureMenuHidden", () => {
  it("OFF の機能のメニュー項目だけを非表示にする", () => {
    const features = { ...allOn, weightTracker: false };

    expect(isFeatureMenuHidden("weight-tracker", features)).toBe(true);
    expect(isFeatureMenuHidden("journal", features)).toBe(false);
  });

  it.each([
    "bug-report",
    "todo-list-management",
    "toString",
    "constructor",
    "__proto__",
    "unknown-menu",
  ])("表示設定に対応するキーが無い %s は常に表示する", (id) => {
    expect(isFeatureMenuHidden(id, allOn)).toBe(false);
  });
});

describe("filterVisibleMenuItems", () => {
  const list = (id: string, isHidden = false) => ({
    id,
    title: id,
    items: [],
    isHidden,
    createdAt: "",
    updatedAt: "",
  });
  const items = ["journal", "todo-list-a", "todo-list-b"].map((id) => ({ id }));
  const ids = (features: VisibleFeaturesState) =>
    filterVisibleMenuItems(items, [list("a"), list("b", true)], features).map(
      (item) => item.id,
    );

  it("非表示の Todoリストを除く", () => {
    expect(ids(allOn)).toEqual(["journal", "todo-list-a"]);
  });

  it("Todoリスト機能が OFF なら Todoリストをすべて除く", () => {
    expect(ids({ ...allOn, todoLists: false })).toEqual(["journal"]);
  });
});

describe("reorderVisibleIds", () => {
  const all = ["a", "hidden", "b", "c"];
  const visible = ["a", "b", "c"];

  it("表示中の枠だけを入れ替え、非表示の位置を保つ", () => {
    expect(reorderVisibleIds(all, visible, 2, 0)).toEqual([
      "c",
      "hidden",
      "a",
      "b",
    ]);
    expect(reorderVisibleIds(all, visible, 0, 2)).toEqual([
      "b",
      "hidden",
      "c",
      "a",
    ]);
  });

  it.each([
    [1, 1],
    [-1, 0],
    [0, 3],
    [3, 0],
    [0.5, 1],
  ])("移動できない添字 %d → %d は null", (from, to) => {
    expect(reorderVisibleIds(all, visible, from, to)).toBeNull();
  });
});
