import {
  canInsertItemBelow,
  hasVisibleDescendant,
  insertItemBelow,
} from "../todoListItemInsertBelow";
import type { TodoListItem } from "../types";

const item = (
  id: string,
  overrides: Partial<TodoListItem> = {},
): TodoListItem => ({
  id,
  title: id,
  isCompleted: false,
  createdAt: "2026-03-07T00:00:00.000Z",
  ...overrides,
});

const newItem = item("new");

const outline = (items: TodoListItem[] | null) =>
  items?.map(({ id, indent }) => `${id}:${indent ?? 0}`);

describe("insertItemBelow", () => {
  it("子孫が見えていなければ、同じ深さで子孫の後ろに入れる（子孫を奪わない）", () => {
    const items = [
      item("parent"),
      item("child", { indent: 1 }),
      item("grandchild", { indent: 2 }),
      item("next"),
    ];

    expect(
      outline(
        insertItemBelow(items, newItem, {
          itemId: "parent",
          asFirstChild: false,
        }),
      ),
    ).toEqual(["parent:0", "child:1", "grandchild:2", "new:0", "next:0"]);
  });

  it("子の下なら、子と同じ深さで入れる", () => {
    const items = [item("parent"), item("child", { indent: 1 }), item("next")];

    expect(
      outline(
        insertItemBelow(items, newItem, {
          itemId: "child",
          asFirstChild: false,
        }),
      ),
    ).toEqual(["parent:0", "child:1", "new:1", "next:0"]);
  });

  it("子孫が見えていれば、直後に最初の子として入れる", () => {
    const items = [item("parent"), item("child", { indent: 1 })];

    expect(
      outline(
        insertItemBelow(items, newItem, {
          itemId: "parent",
          asFirstChild: true,
        }),
      ),
    ).toEqual(["parent:0", "new:1", "child:1"]);
  });

  it("子の深さが飛んでいるときは、その子を新しいアイテムの子にしない深さで入れる", () => {
    const items = [item("parent"), item("deep", { indent: 2 })];

    expect(
      outline(
        insertItemBelow(items, newItem, {
          itemId: "parent",
          asFirstChild: true,
        }),
      ),
    ).toEqual(["parent:0", "new:2", "deep:2"]);
  });

  it("対象のカテゴリを引き継ぎ、対象の背景色は引き継がない", () => {
    const items = [item("a", { categoryId: "work", bgColor: "bg-red-50" })];

    const inserted = insertItemBelow(items, newItem, {
      itemId: "a",
      asFirstChild: false,
    })?.[1];

    expect(inserted).toEqual({ ...newItem, categoryId: "work" });
  });

  it("対象が無ければ null を返す", () => {
    expect(
      insertItemBelow([item("a")], newItem, {
        itemId: "missing",
        asFirstChild: false,
      }),
    ).toBeNull();
  });
});

describe("hasVisibleDescendant", () => {
  it("子が見えていれば true、折りたたまれて見えなければ false", () => {
    const items = [item("parent"), item("child", { indent: 1 })];

    expect(hasVisibleDescendant(items, 0, new Set(["parent", "child"]))).toBe(
      true,
    );
    expect(hasVisibleDescendant(items, 0, new Set(["parent"]))).toBe(false);
  });

  it("完了済みの子が隠れていても、未完了の孫が見えていれば true", () => {
    const items = [
      item("parent"),
      item("done", { indent: 1, isCompleted: true }),
      item("grandchild", { indent: 2 }),
    ];

    expect(
      hasVisibleDescendant(items, 0, new Set(["parent", "grandchild"])),
    ).toBe(true);
  });

  it("直後の隠れた親の子は、対象の子孫に数えない", () => {
    const items = [
      item("target"),
      item("done", { isCompleted: true }),
      item("child-of-done", { indent: 1 }),
    ];

    expect(
      hasVisibleDescendant(items, 0, new Set(["target", "child-of-done"])),
    ).toBe(false);
  });
});

describe("canInsertItemBelow", () => {
  it.each([
    ["未完了の先頭", false, true, true],
    ["未完了の子", false, false, true],
    ["完了済みの子（親のまとまりに残る）", true, false, true],
    ["完了済みの先頭（追加分は未完了の側に出る）", true, true, false],
  ])("%s", (_label, isCompleted, isBlockAnchor, expected) => {
    expect(canInsertItemBelow(item("a", { isCompleted }), isBlockAnchor)).toBe(
      expected,
    );
  });
});
