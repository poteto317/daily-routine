import { render, screen } from "@testing-library/react";
import { TodoListDetail } from "../TodoListDetail";
import { saveTodoLists } from "../storage";
import type { TodoList } from "../types";

const now = "2026-03-07T00:00:00.000Z";

const list: TodoList = {
  id: "list-1",
  title: "買い物",
  items: [
    { id: "a", title: "食品", isCompleted: false, createdAt: now },
    {
      id: "b",
      title: "牛乳",
      isCompleted: false,
      createdAt: now,
      indent: 1,
    },
    { id: "c", title: "電池", isCompleted: false, createdAt: now },
  ],
  createdAt: now,
  updatedAt: now,
};

/** 食品（子: 牛乳）と電池を持つリストを、実物の状態と保存で描画する */
export const renderTodoListDetail = () => {
  saveTodoLists([list]);
  render(
    <TodoListDetail
      listId="list-1"
      categories={[]}
      clipboardItems={[]}
      onSetClipboardAction={() => {}}
      onClearClipboardAction={() => {}}
    />,
  );
};

/** リスト名の編集の入力欄。名前が無いので、追加欄（placeholder がある）以外の欄として探す */
export const findListTitleInput = () =>
  screen
    .queryAllByRole<HTMLInputElement>("textbox")
    .find((input) => !input.placeholder);

export const itemEditingInput = (title: string) =>
  screen.getByRole("textbox", { name: `「${title}」のタイトルを編集` });
