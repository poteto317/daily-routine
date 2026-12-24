import type { HeaderMenuItem } from "@/hooks/headerMenuItemTypes";
import {
  buildFullMenuOrder,
  buildMenuOrderNaturalIds,
  orderHeaderMenuItems,
  sortByMenuOrder,
} from "@/hooks/headerMenuOrder";
import {
  STATICS_AFTER_LISTS,
  STATICS_BEFORE_LISTS,
} from "@/hooks/__fixtures__/menuOrderNaturalIds";

describe("buildMenuOrderNaturalIds", () => {
  it("固定の項目を除いた menuConfig の順に並べ、todo-lists の位置に渡したリストの ID をその順で入れる", () => {
    expect(buildMenuOrderNaturalIds(["todo-list-b", "todo-list-a"])).toEqual([
      ...STATICS_BEFORE_LISTS,
      "todo-list-b",
      "todo-list-a",
      ...STATICS_AFTER_LISTS,
    ]);
  });

  it("リストが 0 件ならリストの ID を含まない", () => {
    expect(buildMenuOrderNaturalIds([])).toEqual([
      ...STATICS_BEFORE_LISTS,
      ...STATICS_AFTER_LISTS,
    ]);
  });

  it("既定の並びでは weekly-log がジャーナルの直後に来る", () => {
    const ids = buildMenuOrderNaturalIds([]);

    expect(ids.indexOf("weekly-log")).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf("weekly-log")).toBe(ids.indexOf("journal") + 1);
  });

  it("home・settings・account-admin と旧来の todo-lists を含まない", () => {
    const ids = buildMenuOrderNaturalIds(["todo-list-a"]);

    expect(ids).not.toContain("home");
    expect(ids).not.toContain("settings");
    expect(ids).not.toContain("account-admin");
    expect(ids).not.toContain("todo-lists");
  });
});

describe("orderHeaderMenuItems（保存済みの並びに weekly-log が無い利用者）", () => {
  const toItem = (id: string) =>
    ({ id, label: id, icon: "", route: "home" }) as HeaderMenuItem;

  it("weekly-log は保存済みの全項目の後ろ、保存順に載っていない他の項目（同期履歴管理）の手前に並び、設定は末尾に固定される", () => {
    const staticItems = [
      "home",
      "journal",
      "weekly-log",
      "bug-report",
      "sync-management",
      "settings",
    ].map(toItem);

    const result = orderHeaderMenuItems({
      staticItems,
      dynamicItems: [],
      menuOrder: ["bug-report", "journal"],
    });

    expect(result.map((item) => item.id)).toEqual([
      "home",
      "bug-report",
      "journal",
      "weekly-log",
      "sync-management",
      "settings",
    ]);
  });
});

describe("sortByMenuOrder", () => {
  const ids = ["todo-list-new", "unknown", "todo-list-a", "calendar"];
  const sorted = (order: string[]) =>
    sortByMenuOrder(ids, (id) => id, ids, order);

  it("保存順に文字列以外が混在しても、有効な項目の順番を保つ", () => {
    const order = [null, "todo-list-a", 42, "unknown"] as unknown as string[];
    expect(sorted(order)).toEqual([
      "todo-list-a",
      "todo-list-new",
      "unknown",
      "calendar",
    ]);
    const full = buildFullMenuOrder(order, ["todo-list-a"]);
    expect(full.slice(0, 2)).toEqual(["todo-list-a", "unknown"]);
    expect(full.every((id) => typeof id === "string")).toBe(true);
  });

  it("重複 ID は先頭の順位を使い、新規リストは最後のリスト位置に続ける", () => {
    expect(
      sorted(["todo-list-a", "calendar", "todo-list-a", "unknown"]),
    ).toEqual(["todo-list-a", "calendar", "todo-list-new", "unknown"]);
  });

  it("旧 Todo 項目が重複しても先頭の旧位置を優先する", () => {
    expect(
      sorted(["todo-lists", "unknown", "todo-list-a", "todo-lists"]),
    ).toEqual(["todo-list-new", "unknown", "todo-list-a", "calendar"]);
  });
});
