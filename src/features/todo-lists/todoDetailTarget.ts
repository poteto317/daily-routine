import type { TodoList } from "./types";

export type TodoListTarget = { lists: TodoList[]; listId: string };
export type TodoItemTarget = TodoListTarget & { itemId: string };
