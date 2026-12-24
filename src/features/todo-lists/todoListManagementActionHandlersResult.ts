import { pickFields } from "@/lib/pickFields";
import type { TodoList } from "./types";

type CreateTodoListManagementActionHandlersResultParams = {
  handleCreate: () => void;
  handleDelete: (list: TodoList) => void;
  handleRename: (listId: string, title: string) => void;
  handleToggleVisibility: (list: TodoList) => void;
  openList: (listId: string) => void;
};

export const createTodoListManagementActionHandlersResult = (
  args: CreateTodoListManagementActionHandlersResultParams,
) =>
  pickFields(
    args,
    "handleCreate",
    "handleDelete",
    "handleRename",
    "handleToggleVisibility",
    "openList",
  );
