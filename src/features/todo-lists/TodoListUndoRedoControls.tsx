"use client";

import texts from "./locales/ja.json";

type TodoListUndoRedoControlsProps = {
  onUndoAction?: () => void;
  onRedoAction?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
};

export const TodoListUndoRedoControls = ({
  onUndoAction,
  onRedoAction,
  canUndo,
  canRedo,
}: TodoListUndoRedoControlsProps) => (
  <>
    <button
      type="button"
      disabled={!canUndo || !onUndoAction}
      onClick={onUndoAction}
      aria-label={texts.list.undoLabel}
      className="text-sm text-gray-500 dark:text-gray-600 hover:text-teal-600 dark:hover:text-teal-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
    >
      ↩
    </button>
    <button
      type="button"
      disabled={!canRedo || !onRedoAction}
      onClick={onRedoAction}
      aria-label={texts.list.redoLabel}
      className="text-sm text-gray-500 dark:text-gray-600 hover:text-teal-600 dark:hover:text-teal-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
    >
      ↪
    </button>
  </>
);
