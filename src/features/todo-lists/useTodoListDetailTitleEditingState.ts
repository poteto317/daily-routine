import { useTodoListDetailTitleEditingActions } from "./useTodoListDetailTitleEditingActions";
import { useTodoListDetailTitleEditingValueState } from "./useTodoListDetailTitleEditingValueState";

type UseTodoListDetailTitleEditingStateParams = {
  listId: string;
  listTitle: string;
  onUpdateListTitle: (listId: string, title: string) => void;
};

export const useTodoListDetailTitleEditingState = ({
  listId,
  listTitle,
  onUpdateListTitle,
}: UseTodoListDetailTitleEditingStateParams) => {
  const {
    editingListTitle,
    readEditingListTitle,
    listTitleInputRef,
    setEditingListTitle,
    writeEditingListTitle,
  } = useTodoListDetailTitleEditingValueState();
  const { cancelEditListTitle, commitEditListTitle, startEditListTitle } =
    useTodoListDetailTitleEditingActions({
      listId,
      listTitle,
      readEditingListTitle,
      onUpdateListTitle,
      setEditingListTitle,
      writeEditingListTitle,
    });

  return {
    cancelEditListTitle,
    commitEditListTitle,
    editingListTitle,
    readEditingListTitle,
    listTitleInputRef,
    writeEditingListTitle,
    startEditListTitle,
  };
};
