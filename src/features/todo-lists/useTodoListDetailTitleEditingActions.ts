import { useCallback } from "react";

type UseTodoListDetailTitleEditingActionsParams = {
  listId: string;
  listTitle: string;
  readEditingListTitle: () => string;
  onUpdateListTitle: (listId: string, title: string) => void;
  setEditingListTitle: (value: boolean) => void;
  writeEditingListTitle: (value: string) => void;
};

export const useTodoListDetailTitleEditingActions = ({
  listId,
  listTitle,
  readEditingListTitle,
  onUpdateListTitle,
  setEditingListTitle,
  writeEditingListTitle,
}: UseTodoListDetailTitleEditingActionsParams) => {
  const startEditListTitle = useCallback(() => {
    writeEditingListTitle(listTitle);
    setEditingListTitle(true);
  }, [listTitle, setEditingListTitle, writeEditingListTitle]);

  const commitEditListTitle = useCallback(() => {
    onUpdateListTitle(listId, readEditingListTitle());
    setEditingListTitle(false);
  }, [readEditingListTitle, listId, onUpdateListTitle, setEditingListTitle]);

  const cancelEditListTitle = useCallback(() => {
    setEditingListTitle(false);
  }, [setEditingListTitle]);

  return {
    cancelEditListTitle,
    commitEditListTitle,
    startEditListTitle,
  };
};
