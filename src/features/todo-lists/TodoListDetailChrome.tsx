"use client";

import { TodoListHeader } from "./TodoListHeader";
import { TodoListProgressBar } from "./TodoListProgressBar";
import { TodoListToolbar } from "./TodoListToolbar";
import { TodoListActionStatusBar } from "./TodoListActionStatusBar";
import type { TodoListDetailChromeProps } from "./mapTodoListDetailViewSections";

/** ヘッダー・進捗・ツールバー・状態バーをこの順で表示する。 */
export const TodoListDetailChrome = ({
  header,
  progress,
  toolbar,
  statusBar,
}: TodoListDetailChromeProps) => (
  <>
    <TodoListHeader {...header} />
    <TodoListProgressBar {...progress} />
    <TodoListToolbar {...toolbar} />
    <TodoListActionStatusBar {...statusBar} />
  </>
);
