"use client";

import {
  useRoutineItemActions,
  type RoutineItemProps,
} from "./useRoutineItemActions";
import { SwipeableRoutineItem } from "@/components/SwipeableRoutineItem";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { RoutineCardContent } from "./RoutineCardContent";
import { SortableRoutineEditModeItem } from "./SortableRoutineEditModeItem";
import { getRoutineItemCardClassName } from "./routineItemModel";
import { shouldUseSwipeOnlyRoutineItem } from "./routineItemPresentation";

/**
 * ソート可能なルーティンアイテムコンポーネント
 * dnd-kitを使用したドラッグ&ドロップによる並び替えをサポート
 * 編集モード時はドラッグハンドル表示、表示モード時は通常のタップアクション
 * @param {Object} props - コンポーネントのprops
 * @param {Routine} props.routine - 表示するルーティン
 * @param {Function} props.onToggle - 完了状態トグルコールバック
 * @param {Function} props.onEdit - 編集ボタンクリックコールバック
 * @param {Function} props.onDelete - 削除ボタンクリックコールバック
 * @param {boolean} [props.isEditMode=true] - 編集モードフラグ
 * @returns {JSX.Element}
 */
export const SortableRoutineItem = (props: RoutineItemProps) => {
  const { routine } = props;
  const nowMinute = useCurrentMinute();
  const {
    swipeAction,
    isEditMode,
    handleCardClick,
    handleEditClick,
    handleDeleteClick,
    onSwipeAction,
  } = useRoutineItemActions(props);

  // 編集モードでない時は通常のコンポーネントを返す
  if (shouldUseSwipeOnlyRoutineItem(isEditMode)) {
    return (
      <SwipeableRoutineItem
        onSwipeAction={onSwipeAction}
        swipeActionType={swipeAction}
        isEditMode={false}
      >
        <div
          onClick={handleCardClick}
          className={getRoutineItemCardClassName({
            routine,
            isEditMode,
            isDraggable: false,
            nowMinute,
          })}
        >
          <RoutineCardContent routine={routine} showDuration />
        </div>
      </SwipeableRoutineItem>
    );
  }

  // 編集モードの時はドラッグ可能なコンポーネント
  return (
    <SortableRoutineEditModeItem
      routine={routine}
      onEditAction={handleEditClick}
      onDeleteAction={handleDeleteClick}
      onSwipeAction={onSwipeAction}
      swipeActionType={swipeAction}
    />
  );
};
