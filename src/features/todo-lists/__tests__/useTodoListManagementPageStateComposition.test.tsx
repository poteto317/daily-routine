import { createRef } from "react";
import { renderHook } from "@testing-library/react";

jest.mock("../todoListManagementPageStateResult", () => ({
  createTodoListManagementPageStateResult: jest.fn(),
}));

jest.mock("../useTodoListManagementDataState", () => ({
  useTodoListManagementDataState: jest.fn(),
}));

jest.mock("../useTodoListManagementDragAndDrop", () => ({
  useTodoListManagementDragAndDrop: jest.fn(),
}));

jest.mock("../useTodoListManagementFormFocus", () => ({
  useTodoListManagementFormFocus: jest.fn(),
}));

jest.mock("@/hooks/useNameFormState", () => ({
  useNameFormState: jest.fn(),
}));

jest.mock("@/hooks/useCategoryNameEditing", () => ({
  useCategoryNameEditing: jest.fn(),
}));

import { useCategoryNameEditing } from "@/hooks/useCategoryNameEditing";
import { useNameFormState } from "@/hooks/useNameFormState";
import { createTodoListManagementPageStateResult } from "../todoListManagementPageStateResult";
import { useTodoListManagementDataState } from "../useTodoListManagementDataState";
import { useTodoListManagementDragAndDrop } from "../useTodoListManagementDragAndDrop";
import { useTodoListManagementFormFocus } from "../useTodoListManagementFormFocus";
import { useTodoListManagementPageState } from "../useTodoListManagementPageState";

describe("useTodoListManagementPageState composition", () => {
  const handleReorderLists = jest.fn();
  const handleRename = jest.fn();
  const form = {
    closeForm: jest.fn(),
    inputRef: createRef<HTMLInputElement>(),
    nameInput: "Inbox",
    openForm: jest.fn(),
    setNameInput: jest.fn(),
    showForm: false,
  };
  const nameEditing = {
    cancelEditCategoryName: jest.fn(),
    commitEditCategoryName: jest.fn(),
    editingCategoryId: "list-1",
    editingCategoryNameValue: "Work",
    setEditingCategoryNameValue: jest.fn(),
    startEditCategoryName: jest.fn(),
  };
  const dnd = { sensors: [], handleDragEnd: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();

    (useNameFormState as jest.Mock).mockReturnValue(form);
    (useTodoListManagementDataState as jest.Mock).mockReturnValue({
      handleCreate: jest.fn(),
      handleDelete: jest.fn(),
      handleRename,
      handleReorderLists,
      handleToggleVisibility: jest.fn(),
      lists: [],
      openList: jest.fn(),
    });
    (useTodoListManagementDragAndDrop as jest.Mock).mockReturnValue(dnd);
    (useCategoryNameEditing as jest.Mock).mockReturnValue(nameEditing);
    (createTodoListManagementPageStateResult as jest.Mock).mockReturnValue({
      composed: true,
    });
  });

  it("form/data/titleEditing/result を compose する", () => {
    const navigate = jest.fn();
    const { result } = renderHook(() =>
      useTodoListManagementPageState({ navigate }),
    );

    expect(useTodoListManagementDataState).toHaveBeenCalledWith({
      closeForm: form.closeForm,
      navigate,
      titleInput: "Inbox",
    });
    expect(useCategoryNameEditing).toHaveBeenCalledWith({ handleRename });
    expect(useTodoListManagementFormFocus).toHaveBeenCalledWith({
      inputRef: form.inputRef,
      showForm: false,
    });
    expect(createTodoListManagementPageStateResult).toHaveBeenCalledWith(
      expect.objectContaining({
        titleInput: "Inbox",
        showForm: false,
        lists: [],
        inputRef: form.inputRef,
        closeForm: form.closeForm,
        openForm: form.openForm,
        setTitleInput: form.setNameInput,
        cancelEditListTitle: nameEditing.cancelEditCategoryName,
        commitEditListTitle: nameEditing.commitEditCategoryName,
        editingListId: "list-1",
        editingListTitleValue: "Work",
        setEditingListTitleValue: nameEditing.setEditingCategoryNameValue,
        startEditListTitle: nameEditing.startEditCategoryName,
      }),
    );
    expect(result.current).toEqual({ composed: true });
  });

  it("DnD のフックに handleReorderLists を渡し、その戻り値を dnd として結果に渡す", () => {
    renderHook(() => useTodoListManagementPageState({ navigate: jest.fn() }));

    expect(
      (useTodoListManagementDragAndDrop as jest.Mock).mock.calls[0][0]
        .onReorderLists,
    ).toBe(handleReorderLists);
    expect(
      (createTodoListManagementPageStateResult as jest.Mock).mock.calls[0][0]
        .dnd,
    ).toBe(dnd);
  });
});
