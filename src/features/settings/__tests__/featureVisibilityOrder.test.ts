import {
  getFeatureMenuIds,
  getFullMenuOrder,
  moveFeature,
  splitFeatureItems,
} from "../helpers/featureVisibilityOrder";
import { VISIBLE_FEATURE_ITEMS } from "../state/constants";

const L1 = "todo-list-a";
const L2 = "todo-list-b";

const sortableKeys = (menuOrder: string[], lists: string[]) =>
  splitFeatureItems(
    VISIBLE_FEATURE_ITEMS,
    getFullMenuOrder(menuOrder, lists),
    lists,
  ).sortable.map((item) => item.key);

describe("featureVisibilityOrder", () => {
  it("menuOrder が空ならメニューの定義順で、固定の項目は定義順で後ろに置く", () => {
    const { sortable, fixed } = splitFeatureItems(
      VISIBLE_FEATURE_ITEMS,
      getFullMenuOrder([], [L1]),
      [L1],
    );

    expect(sortable.slice(0, 3).map((item) => item.key)).toEqual([
      "journal",
      "weeklyLog",
      "weightTracker",
    ]);
    expect(fixed.map((item) => item.key)).toEqual([
      "syncManagement",
      "testMatrix",
      "accountAdmin",
    ]);
  });

  it("menuOrder の順に並べる", () => {
    expect(sortableKeys(["budget", "journal"], [L1]).slice(0, 2)).toEqual([
      "budget",
      "journal",
    ]);
  });

  it("menuOrder にだけある未知の ID を残し、旧来の todo-lists は外す", () => {
    const order = getFullMenuOrder(["future-item", "todo-lists"], [L1]);

    expect(order).toContain("future-item");
    expect(order).not.toContain("todo-lists");
  });

  it("Todoリストが 0 件なら todo-lists を行の ID にし、本来の位置に置く", () => {
    const order = getFullMenuOrder(["budget", "preset", "journal"], []);

    expect(order.indexOf("todo-lists")).toBe(order.indexOf("preset") + 1);
    expect(getFeatureMenuIds("todoLists", order, [])).toEqual(["todo-lists"]);
  });

  it("固定の項目はメニュー ID を持たない", () => {
    const order = getFullMenuOrder([], [L1]);

    expect(getFeatureMenuIds("syncManagement", order, [L1])).toEqual([]);
    expect(getFeatureMenuIds("testMatrix", order, [L1])).toEqual([]);
    expect(getFeatureMenuIds("accountAdmin", order, [L1])).toEqual([]);
  });

  it("下へ動かすと相手の後ろ、上へ動かすと相手の前に入る", () => {
    const order = ["a", "x", "b", "c"];

    expect(moveFeature(order, ["a"], ["b"], [])).toEqual(["x", "b", "a", "c"]);
    expect(moveFeature(order, ["c"], ["a"], [])).toEqual(["c", "a", "x", "b"]);
  });

  it("離れた Todoリストをまとめ、行全体の後ろへ入れる", () => {
    expect(moveFeature(["a", L1, "b", L2], ["a"], [L1, L2], [L1, L2])).toEqual([
      L1,
      L2,
      "a",
      "b",
    ]);
  });

  it("他の行を動かしても Todoリストはまとまる", () => {
    expect(moveFeature([L1, "a", L2, "b"], ["b"], ["a"], [L1, L2])).toEqual([
      L1,
      L2,
      "b",
      "a",
    ]);
  });

  it("Todoリストの行を動かすと全リストが移動する", () => {
    expect(moveFeature([L1, "a", L2, "b"], [L1, L2], ["b"], [L1, L2])).toEqual([
      "a",
      "b",
      L1,
      L2,
    ]);
  });

  it.each([
    [[], ["a"]],
    [["a"], []],
    [["a"], ["a"]],
    [["zzz"], ["a"]],
    [["a"], ["zzz"]],
  ])("移動できない入力 %j → %j は null", (active, over) => {
    expect(moveFeature(["a", "b"], active, over, [])).toBeNull();
  });

  it("0 件でも Todoリストの行を動かせ、後で作るリストはその位置に出る", () => {
    const order = getFullMenuOrder([], []);
    const moved = moveFeature(order, ["todo-lists"], ["journal"], []);

    expect(moved?.slice(0, 2)).toEqual(["todo-lists", "journal"]);
    expect(getFullMenuOrder(moved ?? [], [L1]).slice(0, 2)).toEqual([
      L1,
      "journal",
    ]);
  });

  it("Todoリストの行は、非表示のリストではなく表示中のリストの位置に置く", () => {
    const order = getFullMenuOrder([L1, "journal", L2], [L1, L2], [L2]);

    expect(order.slice(0, 3)).toEqual(["journal", L1, L2]);
  });

  it("0 件で削除済みリストの ID があれば、新しいリストが出る位置に行を置く", () => {
    const order = getFullMenuOrder(["todo-list-old", "journal"], []);

    expect(order.slice(0, 3)).toEqual([
      "todo-list-old",
      "todo-lists",
      "journal",
    ]);
  });
});
