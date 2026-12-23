"use client";

import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { getTodoLists } from "@/features/todo-lists/storage";
import { restrictToSortableListBounds } from "@/features/todo-lists/restrictToSortableListBounds";
import { isTodoListVisible } from "@/features/todo-lists/todoListVisibilityPredicate";
import { useTodoDndSensors } from "@/features/todo-lists/useTodoDndSensors";
import { toTodoListMenuItemId } from "@/hooks/dynamicTodoMenuItems";
import { type VisibleFeaturesState } from "../state/featureVisibility";
import {
  FEATURE_VISIBILITY_ITEMS,
  getUpdatedVisibleFeatures,
} from "../helpers/featureVisibility";
import {
  getFeatureMenuIds,
  getFullMenuOrder,
  moveFeature,
  splitFeatureItems,
} from "../helpers/featureVisibilityOrder";
import {
  FeatureVisibilityItem,
  SortableFeatureVisibilityItem,
} from "./FeatureVisibilityItem";
import texts from "../locales/ja.json";

/** 行の中心を一覧の枠の中に制限する（参照を安定させるためモジュールの外に置く） */
const MODIFIERS = [restrictToSortableListBounds];
const GRID_CLASS_NAME = "grid grid-cols-1 md:grid-cols-2 gap-3";

type Props = {
  visibleFeatures: VisibleFeaturesState;
  setVisibleFeatures: (value: VisibleFeaturesState) => void;
  menuOrder: string[];
  setMenuOrderAction: (order: string[]) => void;
};

export const FeatureVisibilitySection = ({
  visibleFeatures,
  setVisibleFeatures,
  menuOrder,
  setMenuOrderAction,
}: Props) => {
  const sensors = useTodoDndSensors();
  const todoLists = getTodoLists();
  const toMenuId = (list: { id: string }) => toTodoListMenuItemId(list.id);
  const todoListMenuIds = todoLists.map(toMenuId);
  const fullOrder = getFullMenuOrder(
    menuOrder,
    todoListMenuIds,
    todoLists.filter(isTodoListVisible).map(toMenuId),
  );
  const { sortable, fixed } = splitFeatureItems(
    FEATURE_VISIBILITY_ITEMS,
    fullOrder,
    todoListMenuIds,
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const idsOf = (key: string) =>
      getFeatureMenuIds(
        key as keyof VisibleFeaturesState,
        fullOrder,
        todoListMenuIds,
      );
    const order = moveFeature(
      fullOrder,
      idsOf(String(active.id)),
      idsOf(String(over.id)),
      todoListMenuIds,
    );
    if (order) setMenuOrderAction(order);
  };

  const toItemProps = ({
    key,
    label,
    icon,
  }: (typeof FEATURE_VISIBILITY_ITEMS)[number]) => ({
    label,
    icon,
    checked: visibleFeatures[key],
    onToggleAction: () =>
      setVisibleFeatures(getUpdatedVisibleFeatures(visibleFeatures, key)),
  });

  return (
    <div className="border-t dark:border-gray-600 pt-6">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-black mb-4">
        {texts.featureVisibility.title}
      </h3>
      <p className="text-xs text-gray-500 dark:text-gray-600 mb-4">
        {texts.featureVisibility.description}
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={MODIFIERS}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={sortable.map((item) => item.key)}
          strategy={rectSortingStrategy}
        >
          <div className={GRID_CLASS_NAME}>
            {sortable.map((item) => (
              <SortableFeatureVisibilityItem
                key={item.key}
                id={item.key}
                {...toItemProps(item)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <div className={`${GRID_CLASS_NAME} mt-3`}>
        {fixed.map((item) => (
          <FeatureVisibilityItem key={item.key} {...toItemProps(item)} />
        ))}
      </div>
    </div>
  );
};
