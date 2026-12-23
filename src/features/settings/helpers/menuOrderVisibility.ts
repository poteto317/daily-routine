import { isTodoListVisible } from "@/features/todo-lists/todoListVisibilityPredicate";
import type { TodoList } from "@/features/todo-lists/types";
import { toTodoListMenuItemId } from "@/hooks/dynamicTodoMenuItems";
import { FEATURE_KEY_MAP } from "@/hooks/staticHeaderMenuItems";
import type { VisibleFeaturesState } from "../state/featureVisibility";

const isFeatureMenuId = (id: string): id is keyof typeof FEATURE_KEY_MAP =>
  Object.prototype.hasOwnProperty.call(FEATURE_KEY_MAP, id);

/** 表示設定で OFF にしている機能のメニュー項目かどうか。 */
export const isFeatureMenuHidden = (
  menuId: string,
  visibleFeatures: VisibleFeaturesState,
): boolean =>
  isFeatureMenuId(menuId) && !visibleFeatures[FEATURE_KEY_MAP[menuId]];

/**
 * 並び順の一覧に出す項目を返す。Todoリストは「Todoリスト」機能が ON で、
 * リストが非表示でないものだけ。それ以外は表示設定に従う。
 */
export const filterVisibleMenuItems = <T extends { id: string }>(
  items: T[],
  todoLists: TodoList[],
  visibleFeatures: VisibleFeaturesState,
): T[] => {
  const shownByTodoListId = new Map(
    todoLists.map((list) => [
      toTodoListMenuItemId(list.id),
      visibleFeatures.todoLists && isTodoListVisible(list),
    ]),
  );
  return items.filter(
    (item) =>
      shownByTodoListId.get(item.id) ??
      !isFeatureMenuHidden(item.id, visibleFeatures),
  );
};

/**
 * 表示中の項目を並び替えた、全件の ID の順を返す。非表示の ID は配列上の位置を保つ。
 * from・to は visibleIds の添字。移動が成り立たないときは null。
 */
export const reorderVisibleIds = (
  allIds: string[],
  visibleIds: string[],
  from: number,
  to: number,
): string[] | null => {
  const isIndex = (index: number) =>
    Number.isInteger(index) && index >= 0 && index < visibleIds.length;
  if (!isIndex(from) || !isIndex(to) || from === to) return null;

  const moved = [...visibleIds];
  const [target] = moved.splice(from, 1);
  moved.splice(to, 0, target);

  const visibleSet = new Set(visibleIds);
  let cursor = 0;
  return allIds.map((id) => (visibleSet.has(id) ? moved[cursor++] : id));
};
