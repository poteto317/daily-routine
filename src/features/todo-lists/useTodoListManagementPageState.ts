import { useCategoryNameEditing } from "@/hooks/useCategoryNameEditing";
import { useNameFormState } from "@/hooks/useNameFormState";
import { useTodoListManagementFormFocus } from "./useTodoListManagementFormFocus";
import { useTodoListManagementDataState } from "./useTodoListManagementDataState";
import { useTodoListManagementDragAndDrop } from "./useTodoListManagementDragAndDrop";
import { createTodoListManagementPageStateResult } from "./todoListManagementPageStateResult";

type UseTodoListManagementPageStateParams = {
  navigate: (page: "todo-lists") => void;
};

export const useTodoListManagementPageState = ({
  navigate,
}: UseTodoListManagementPageStateParams) => {
  const {
    closeForm,
    inputRef,
    nameInput: titleInput,
    openForm,
    setNameInput: setTitleInput,
    showForm,
  } = useNameFormState();
  const dataState = useTodoListManagementDataState({
    titleInput,
    closeForm,
    navigate,
  });
  const dnd = useTodoListManagementDragAndDrop({
    onReorderLists: dataState.handleReorderLists,
  });
  const titleEditing = useCategoryNameEditing({
    handleRename: dataState.handleRename,
  });

  useTodoListManagementFormFocus({ inputRef, showForm });

  return createTodoListManagementPageStateResult({
    inputRef,
    lists: dataState.lists,
    showForm,
    titleInput,
    closeForm,
    dnd,
    handleCreate: dataState.handleCreate,
    handleDelete: dataState.handleDelete,
    handleToggleVisibility: dataState.handleToggleVisibility,
    openForm,
    openList: dataState.openList,
    setTitleInput,
    cancelEditListTitle: titleEditing.cancelEditCategoryName,
    commitEditListTitle: titleEditing.commitEditCategoryName,
    editingListId: titleEditing.editingCategoryId,
    editingListTitleValue: titleEditing.editingCategoryNameValue,
    setEditingListTitleValue: titleEditing.setEditingCategoryNameValue,
    startEditListTitle: titleEditing.startEditCategoryName,
  });
};
