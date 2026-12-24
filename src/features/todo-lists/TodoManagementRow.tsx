import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TodoItemDragHandle } from "./TodoItemDragHandle";

type Props = {
  id: string;
  name: string;
  isEditing: boolean;
  onEdit: () => void;
  onDelete: () => void;
  children: ReactNode;
  controls: ReactNode;
};

export const TodoManagementRow = ({
  id,
  name,
  isEditing,
  onEdit,
  onDelete,
  children,
  controls,
}: Props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className="flex items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-200 rounded-lg"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <TodoItemDragHandle
          attributes={attributes}
          listeners={listeners}
          tone="onLight"
        />
        {children}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {controls}
        {!isEditing && (
          <button
            type="button"
            onClick={onEdit}
            className="text-gray-300 hover:text-teal-500 dark:text-gray-500 dark:hover:text-teal-700 transition-colors text-base leading-none"
            aria-label={`${name} を編集`}
          >
            ✏️
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="text-gray-300 hover:text-red-400 dark:text-gray-500 dark:hover:text-red-600 transition-colors text-base leading-none ml-1"
          aria-label={`${name} を削除`}
        >
          🗑️
        </button>
      </div>
    </div>
  );
};
