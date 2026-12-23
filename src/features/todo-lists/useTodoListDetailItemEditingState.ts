import { useCallback, useState } from "react";
import { useEditingTitleRef } from "./useEditingTitleRef";
import { createTodoListDetailItemEditingStateResult } from "./todoListDetailItemEditingStateResult";

export const useTodoListDetailItemEditingState = () => {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const { readTitle: readEditingItemTitle, writeTitle: writeEditingItemTitle } =
    useEditingTitleRef();

  const startEditItem = useCallback(
    (itemId: string, currentTitle: string) => {
      setEditingItemId(itemId);
      writeEditingItemTitle(currentTitle);
    },
    [writeEditingItemTitle],
  );

  return createTodoListDetailItemEditingStateResult({
    editingItemId,
    readEditingItemTitle,
    setEditingItemId,
    startEditItem,
    writeEditingItemTitle,
  });
};
