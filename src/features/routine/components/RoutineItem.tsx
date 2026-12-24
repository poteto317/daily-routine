"use client";

import {
  useRoutineItemActions,
  type RoutineItemProps,
} from "./useRoutineItemActions";
import { SwipeableRoutineItem } from "@/components/SwipeableRoutineItem";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { RoutineCardContent } from "./RoutineCardContent";
import { getRoutineItemCardClassName } from "./routineItemModel";
import {
  ROUTINE_ITEM_DELETE_LABEL,
  ROUTINE_ITEM_EDIT_LABEL,
} from "./routineItemPresentation";

/**
 * ルーティンアイテムコンポーネント
 * ドラッグ&ドロップ不要の場合に使用する軽量版ルーティン表示コンポーネント
 * スワイプアクション、完了トグル、編集・削除ボタンをサポート
 * @param {Object} props - コンポーネントのprops
 * @param {Routine} props.routine - 表示するルーティン
 * @param {Function} props.onToggle - 完了状態トグルコールバック
 * @param {Function} props.onEdit - 編集ボタンクリックコールバック
 * @param {Function} props.onDelete - 削除ボタンクリックコールバック
 * @param {boolean} [props.isEditMode=true] - 編集モードフラグ
 * @returns {JSX.Element}
 */
export const RoutineItem = (props: RoutineItemProps) => {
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

  const cardContent = (
    <div
      onClick={handleCardClick}
      className={`${getRoutineItemCardClassName({
        routine,
        isEditMode,
        isDraggable: false,
        nowMinute,
      })} flex-col sm:flex-row sm:items-center`}
    >
      <RoutineCardContent routine={routine} />

      {isEditMode && (
        <div
          className="flex gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleEditClick}
            className="px-3 py-1 text-sm font-medium text-blue-600 hover:bg-blue-100 dark:text-blue-700 dark:hover:bg-blue-200 rounded transition-colors"
          >
            {ROUTINE_ITEM_EDIT_LABEL}
          </button>
          <button
            onClick={handleDeleteClick}
            className="px-3 py-1 text-sm font-medium text-red-600 hover:bg-red-100 dark:text-red-700 dark:hover:bg-red-200 rounded transition-colors"
          >
            {ROUTINE_ITEM_DELETE_LABEL}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <SwipeableRoutineItem
      onSwipeAction={onSwipeAction}
      swipeActionType={swipeAction}
      isEditMode={isEditMode}
    >
      {cardContent}
    </SwipeableRoutineItem>
  );
};
