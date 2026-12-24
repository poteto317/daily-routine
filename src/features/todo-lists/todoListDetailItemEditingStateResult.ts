import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type TodoListDetailItemEditingStateResultInput = {
  editingItemId: string | null;
  readEditingItemTitle: () => string;
  setEditingItemId: Dispatch<SetStateAction<string | null>>;
  startEditItem: (itemId: string, currentTitle: string) => void;
  writeEditingItemTitle: (title: string) => void;
};

export const createTodoListDetailItemEditingStateResult = (
  args: TodoListDetailItemEditingStateResultInput,
) =>
  pickFields(
    args,
    "editingItemId",
    "readEditingItemTitle",
    "setEditingItemId",
    "startEditItem",
    "writeEditingItemTitle",
  );
