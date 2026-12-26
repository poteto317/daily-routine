import { getItemBlockEndIndex } from "./todoListItemBlockRange";
import { isItemCompleted } from "./todoListItemCompletedPredicate";
import { getItemIndentLevel } from "./todoListItemIndentLevel";
import type { TodoListItem } from "./types";

/** 「下に追加」の対象。asFirstChild は、対象の子孫が画面に見えているときに true */
export type InsertBelowTarget = { itemId: string; asFirstChild: boolean };

/**
 * 画面で対象のすぐ下に出る位置へ、新しいアイテムを入れる。
 * 画面は完了状態とカテゴリで並べ替わるため、対象のカテゴリも引き継いで同じまとまりに置く。
 *
 * - 子孫が見えているとき: 対象の直後に最初の子として入れる。次のアイテムより浅くすると
 *   それを子にしてしまうため、深い方に合わせる。
 * - それ以外: 見えない子孫を子にしないよう、子孫の後ろに対象と同じ深さで入れる。
 *
 * 対象が無ければ null を返す。
 */
export const insertItemBelow = (
  items: TodoListItem[],
  newItem: TodoListItem,
  { itemId, asFirstChild }: InsertBelowTarget,
): TodoListItem[] | null => {
  const targetIndex = items.findIndex((item) => item.id === itemId);
  if (targetIndex === -1) return null;

  const target = items[targetIndex];
  const targetIndent = getItemIndentLevel(target);
  const nextItem = items[targetIndex + 1];

  const insertIndex = asFirstChild
    ? targetIndex + 1
    : getItemBlockEndIndex(items, targetIndex);
  const indent = asFirstChild
    ? Math.max(targetIndent + 1, nextItem ? getItemIndentLevel(nextItem) : 0)
    : targetIndent;

  return [
    ...items.slice(0, insertIndex),
    {
      ...newItem,
      ...(indent > 0 && { indent }),
      ...(target.categoryId !== undefined && { categoryId: target.categoryId }),
    },
    ...items.slice(insertIndex),
  ];
};

/** 保存の並びで index のアイテムの子孫が、画面に 1 件でも見えているか */
export const hasVisibleDescendant = (
  items: TodoListItem[],
  index: number,
  visibleItemIds: ReadonlySet<string>,
): boolean =>
  items
    .slice(index + 1, getItemBlockEndIndex(items, index))
    .some((item) => visibleItemIds.has(item.id));

/**
 * 「下に追加」を使えるか。追加するアイテムは未完了なので、完了済みのまとまりの先頭の
 * 下には置けない。完了済みの子は親のまとまりに残るので使える。
 */
export const canInsertItemBelow = (
  item: TodoListItem,
  isBlockAnchor: boolean,
): boolean => !(isBlockAnchor && isItemCompleted(item));
