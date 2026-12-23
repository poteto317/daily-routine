import { useCallback, type Dispatch, type SetStateAction } from "react";

type UseTodoListDetailItemEditingActionsParams = {
  readEditingItemTitle: () => string;
  listId: string;
  onUpdateItemTitle: (listId: string, itemId: string, title: string) => void;
  setEditingItemId: Dispatch<SetStateAction<string | null>>;
};

export const useTodoListDetailItemEditingActions = ({
  readEditingItemTitle,
  listId,
  onUpdateItemTitle,
  setEditingItemId,
}: UseTodoListDetailItemEditingActionsParams) => {
  const commitEditItem = useCallback(
    (itemId: string) => {
      onUpdateItemTitle(listId, itemId, readEditingItemTitle());
      setEditingItemId(null);
    },
    [readEditingItemTitle, listId, onUpdateItemTitle, setEditingItemId],
  );

  const cancelEditItem = useCallback(() => {
    setEditingItemId(null);
  }, [setEditingItemId]);

  return {
    cancelEditItem,
    commitEditItem,
  };
};
