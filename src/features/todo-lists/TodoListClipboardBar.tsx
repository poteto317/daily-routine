"use client";

import { TodoListCommandBar } from "./TodoListCommandBar";
import texts from "./locales/ja.json";

type TodoListClipboardBarProps = {
  clipboardCount: number;
  onPasteAction: () => void;
  onClearClipboardAction: () => void;
};

/**
 * クリップボードバー。
 * ペースト待ち件数の表示・ペースト・キャンセルを担当する。
 */
export const TodoListClipboardBar = ({
  clipboardCount,
  onPasteAction,
  onClearClipboardAction,
}: TodoListClipboardBarProps) => (
  <TodoListCommandBar
    tone="amber"
    message={`📋 ${texts.list.pasteMessage.replace("{count}", String(clipboardCount))}`}
    clearLabel={texts.list.cancelClipboardButton}
    actionLabel={`📋 ${texts.list.pasteButton}`}
    onClear={onClearClipboardAction}
    onAction={onPasteAction}
  />
);
