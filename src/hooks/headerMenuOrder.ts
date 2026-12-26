import { menuConfig } from "@/config";
import { TODO_LIST_MENU_ID_PREFIX } from "@/hooks/dynamicTodoMenuItems";
import type { HeaderMenuItem } from "@/hooks/headerMenuItemTypes";

const STATIC_MENU_ITEM_IDS = new Set(
  menuConfig.menuItems.map((item) => item.id),
);
const PINNED_FIRST = new Set(["home"]);
const PINNED_LAST = new Set(["settings", "account-admin"]);

export const isTodoListMenuItemId = (id: string): boolean =>
  typeof id === "string" &&
  id.startsWith(TODO_LIST_MENU_ID_PREFIX) &&
  !STATIC_MENU_ITEM_IDS.has(id);

/** 保存順に重複があっても項目の順位は先頭、追加する Todo の基準は最後のリストにする。 */
const createMenuRank = (menuOrder: string[], totalItems: number) => {
  const firstIndex = new Map<string, number>();
  let lastTodoIndex: number | undefined;
  menuOrder.forEach((id, index) => {
    if (typeof id !== "string") return;
    if (!firstIndex.has(id)) firstIndex.set(id, index);
    if (isTodoListMenuItemId(id)) lastTodoIndex = index;
  });
  // 画面ごとに異なる表示項目には依存せず、旧 Todo の位置があれば優先する。
  const todoAnchor = firstIndex.get(LEGACY_TODO_LISTS_MENU_ID) ?? lastTodoIndex;
  return (id: string, fallbackIndex: number): number => {
    const index = firstIndex.get(id);
    if (index !== undefined) return index;
    if (todoAnchor !== undefined && isTodoListMenuItemId(id)) {
      // 0 と 1 の間の値を足し、次の項目との間で自然順を保つ。
      return todoAnchor + (fallbackIndex + 1) / (totalItems + 1);
    }
    return menuOrder.length + fallbackIndex;
  };
};

export const sortByMenuOrder = <T>(
  items: T[],
  getId: (item: T) => string,
  naturalOrderIds: string[],
  menuOrder: string[],
): T[] => {
  const naturalIndexById = new Map(
    naturalOrderIds.map((id, index) => [id, index]),
  );
  const rankOf = createMenuRank(menuOrder, naturalOrderIds.length);
  const decorated = items.map((item) => {
    const id = getId(item);
    return {
      item,
      rank: rankOf(id, naturalIndexById.get(id) ?? 0),
    };
  });

  decorated.sort((left, right) => left.rank - right.rank);
  return decorated.map(({ item }) => item);
};

/**
 * menuOrder を全項目の配列として書き直すときの自然順。
 * menuConfig の順に、固定の項目（先頭の home・末尾の settings / account-admin）を除いて並べ、
 * "todo-lists" の位置に渡した Todoリストのメニュー ID を順に入れる。
 * 表示設定や管理者かどうかでは絞らない（絞ってもメニューに出る項目同士の相対順は変わらない）。
 */
export const buildMenuOrderNaturalIds = (todoListMenuIds: string[]): string[] =>
  menuConfig.menuItems.flatMap((item) => {
    if (item.id === LEGACY_TODO_LISTS_MENU_ID) return todoListMenuIds;
    if (PINNED_FIRST.has(item.id) || PINNED_LAST.has(item.id)) return [];
    return [item.id];
  });

/** 旧来の「Todoリスト」全体の並び位置を表すメニュー ID */
export const LEGACY_TODO_LISTS_MENU_ID = "todo-lists";

/** 設定画面で並び替えられるメニュー項目の ID */
export const REORDERABLE_MENU_IDS: ReadonlySet<string> = new Set([
  "journal",
  "weekly-log",
  "calendar",
  "statistics",
  "pomodoro",
  "worktracker",
  "weight-tracker",
  "workout-tracker",
  "meal",
  "budget",
  "shopping-list",
  "weather",
  "preset",
  LEGACY_TODO_LISTS_MENU_ID,
  "todo-list-management",
  "bug-report",
]);

/**
 * 全メニュー項目を今の順に並べた配列を返す（menuOrder を書き直すときの基準）。
 * menuOrder にだけある未知の ID（新しい版の端末が書いた ID・削除済みリストの ID）は残す。
 * 旧来の "todo-lists" は、menuOrder にあるだけなら外す（todoListMenuIds に渡せば残る）。
 */
export const buildFullMenuOrder = (
  menuOrder: string[],
  todoListMenuIds: string[],
): string[] => {
  const naturalIds = buildMenuOrderNaturalIds(todoListMenuIds);
  const naturalIdSet = new Set(naturalIds);
  const extraIds = Array.from(new Set(menuOrder)).filter(
    (id) =>
      typeof id === "string" &&
      !naturalIdSet.has(id) &&
      id !== LEGACY_TODO_LISTS_MENU_ID,
  );
  const candidates = [...naturalIds, ...extraIds];
  return sortByMenuOrder(candidates, (id) => id, candidates, menuOrder);
};

type OrderHeaderMenuItemsParams = {
  staticItems: HeaderMenuItem[];
  dynamicItems: HeaderMenuItem[];
  menuOrder: string[];
};

export const orderHeaderMenuItems = ({
  staticItems,
  dynamicItems,
  menuOrder,
}: OrderHeaderMenuItemsParams): HeaderMenuItem[] => {
  const pinnedFirst = staticItems.filter((item) => PINNED_FIRST.has(item.id));
  const staticReorderable = staticItems.filter(
    (item) => !PINNED_FIRST.has(item.id) && !PINNED_LAST.has(item.id),
  );
  const pinnedLast = staticItems.filter((item) => PINNED_LAST.has(item.id));
  const reorderable = [...staticReorderable, ...dynamicItems];
  const defaultOrderIds = menuConfig.menuItems.flatMap((item) => {
    if (item.id === LEGACY_TODO_LISTS_MENU_ID) {
      return dynamicItems.map((dynamicItem) => dynamicItem.id);
    }

    return reorderable.some((reorderableItem) => reorderableItem.id === item.id)
      ? [item.id]
      : [];
  });
  const sortedReorderable = sortByMenuOrder(
    reorderable,
    (item) => item.id,
    defaultOrderIds,
    menuOrder,
  );

  return [...pinnedFirst, ...sortedReorderable, ...pinnedLast];
};
