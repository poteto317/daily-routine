/** @jest-environment node */
import {
  findGroupedItem,
  appendGroupedItem,
  replaceGroupedItem,
} from "../../operations/groupedItems";

const first = { id: "a", value: 1 };
const other = { id: "b", value: 2 };
const second = { id: "a", value: 3 };
const groups = { old: [first, other, second], next: [second] };

it("重複した ID では格納順の先頭を返す", () => {
  expect(findGroupedItem(groups, "a")).toEqual({ key: "old", item: first });
  expect(findGroupedItem(groups, "missing")).toBeNull();
});

it("指定したキーだけで同じ ID をすべて置換し、入力と他のキーを保つ", () => {
  const updated = { id: "a", value: 4 };
  const result = replaceGroupedItem(groups, "old", updated);
  expect(result.old).toEqual([updated, other, updated]);
  expect(result.next).toBe(groups.next);
  expect(groups.old).toEqual([first, other, second]);
});

it("既存の末尾や新規キーに追加し、元の配列は変更しない", () => {
  expect(appendGroupedItem(groups, "next", other).next).toEqual([
    second,
    other,
  ]);
  expect(appendGroupedItem(groups, "new", other).new).toEqual([other]);
  expect(groups.next).toEqual([second]);
});
