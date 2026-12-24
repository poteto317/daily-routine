import {
  buildFullMenuOrder,
  buildMenuOrderNaturalIds,
  isTodoListMenuItemId,
  LEGACY_TODO_LISTS_MENU_ID,
  REORDERABLE_MENU_IDS,
} from "@/hooks/headerMenuOrder";
import { FEATURE_KEY_MAP } from "@/hooks/staticHeaderMenuItems";
import type { VisibleFeaturesState } from "../state/featureVisibility";

type FeatureKey = keyof VisibleFeaturesState;

/**
 * Todoリストが 0 件でも「Todoリスト」の行の位置を保てるように、旧来の ID で代用する。
 * 保存に残るので、後で作る最初のリストはこの位置に出る。
 */
const toRowTodoListIds = (todoListMenuIds: string[]): string[] =>
  todoListMenuIds.length > 0 ? todoListMenuIds : [LEGACY_TODO_LISTS_MENU_ID];

/**
 * 離れている Todoリストを、順を保って 1 か所にまとめる。
 * 位置は anchorIds（表示中のリスト）の最初、無ければ全リストの最初。
 */
const gatherTodoLists = (
  order: string[],
  todoListMenuIds: string[],
  anchorIds: string[] = todoListMenuIds,
): string[] => {
  const lists = order.filter((id) => todoListMenuIds.includes(id));
  const anchor = lists.find((id) => anchorIds.includes(id)) ?? lists[0];
  return order.flatMap((id) => {
    if (!todoListMenuIds.includes(id)) return [id];
    return id === anchor ? lists : [];
  });
};

/** 並び替えの基準になる、全メニュー項目を今の順に並べた配列を返す。 */
export const getFullMenuOrder = (
  menuOrder: string[],
  todoListMenuIds: string[],
  visibleTodoListMenuIds: string[] = todoListMenuIds,
): string[] => {
  const rowTodoListIds = toRowTodoListIds(todoListMenuIds);
  const ordered = buildFullMenuOrder(menuOrder, rowTodoListIds);

  const needsPlacement =
    todoListMenuIds.length === 0 &&
    !menuOrder.includes(LEGACY_TODO_LISTS_MENU_ID);
  if (!needsPlacement) {
    return gatherTodoLists(ordered, todoListMenuIds, visibleTodoListMenuIds);
  }

  // 後で作るリストが出る位置に合わせる。削除済みリストの ID があればその最後の直後、
  // 無ければ定義上の直前の項目の後ろ（未掲載のままだと末尾に回る）
  const naturalIds = buildMenuOrderNaturalIds(rowTodoListIds);
  const previousId =
    [...menuOrder].reverse().find(isTodoListMenuItemId) ??
    naturalIds[naturalIds.indexOf(LEGACY_TODO_LISTS_MENU_ID) - 1];
  const rest = ordered.filter((id) => id !== LEGACY_TODO_LISTS_MENU_ID);
  rest.splice(rest.indexOf(previousId) + 1, 0, LEGACY_TODO_LISTS_MENU_ID);
  return rest;
};

/** 表示設定の 1 行が表すメニュー ID を、今の順で返す。固定の行は空。 */
export const getFeatureMenuIds = (
  key: FeatureKey,
  fullOrder: string[],
  todoListMenuIds: string[],
): string[] => {
  const menuIds = Object.entries(FEATURE_KEY_MAP)
    .filter(([, featureKey]) => featureKey === key)
    .map(([menuId]) => menuId)
    .filter((menuId) => REORDERABLE_MENU_IDS.has(menuId));
  if (menuIds.length === 0) return [];
  const rowIds =
    key === "todoLists" ? toRowTodoListIds(todoListMenuIds) : menuIds;
  return fullOrder.filter((id) => rowIds.includes(id));
};

/** 並び替えできる行（メニュー順）と、固定の行（定義順）に分ける。 */
export const splitFeatureItems = <T extends { key: FeatureKey }>(
  items: readonly T[],
  fullOrder: string[],
  todoListMenuIds: string[],
): {
  sortable: T[];
  fixed: T[];
  menuIdsByKey: ReadonlyMap<string, string[]>;
} => {
  const menuIdsByKey = new Map<string, string[]>();
  const positioned: { item: T; index: number }[] = [];
  const fixed: T[] = [];
  for (const item of items) {
    const ids = getFeatureMenuIds(item.key, fullOrder, todoListMenuIds);
    if (ids.length === 0) {
      fixed.push(item);
      continue;
    }
    menuIdsByKey.set(item.key, ids);
    positioned.push({ item, index: fullOrder.indexOf(ids[0]) });
  }
  positioned.sort((a, b) => a.index - b.index);
  return { sortable: positioned.map(({ item }) => item), fixed, menuIdsByKey };
};

/**
 * 行を相手の行の位置へ動かした順を返す。移動が成り立たないときは null。
 * 下へ動かすときは相手の行の後ろ、上へ動かすときは前に入れる。
 */
export const moveFeature = (
  fullOrder: string[],
  activeIds: string[],
  overIds: string[],
  todoListMenuIds: string[],
): string[] | null => {
  // 固定の行はメニュー ID を持たない
  if (activeIds.length === 0 || overIds.length === 0) return null;

  const gathered = gatherTodoLists(fullOrder, todoListMenuIds);
  const from = gathered.indexOf(activeIds[0]);
  const to = gathered.indexOf(overIds[0]);
  if (from === -1 || to === -1 || from === to) return null;

  const moving = gathered.filter((id) => activeIds.includes(id));
  const rest = gathered.filter((id) => !activeIds.includes(id));
  const overStart = rest.indexOf(overIds[0]);
  const insertAt = from < to ? overStart + overIds.length : overStart;
  rest.splice(insertAt, 0, ...moving);
  return rest;
};
