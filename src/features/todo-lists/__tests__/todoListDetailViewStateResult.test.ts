import { createTodoListDetailViewStateResult } from "../todoListDetailViewStateResult";

describe("createTodoListDetailViewStateResult", () => {
  it("computed/editing の公開 shape を返す", () => {
    const detailComputed = {
      collapsedItemIds: new Set<string>(),
      hideCompleted: false,
      progress: { completed: 0, total: 0, percentage: 0 },
      toggleCollapseItem: jest.fn(),
      toggleHideCompleted: jest.fn(),
      visibleItems: [] as never[],
      categoryLookup: new Map(),
    };
    const detailEditing = {
      editingItemId: null,
      readEditingItemTitle: jest.fn(() => ""),
      editingListTitle: false,
      readEditingListTitle: jest.fn(() => "Inbox"),
      setEditingItemId: jest.fn(),
      writeEditingItemTitle: jest.fn(),
      writeEditingListTitle: jest.fn(),
      cancelEditItem: jest.fn(),
      commitEditItem: jest.fn(),
      startEditItem: jest.fn(),
      cancelEditListTitle: jest.fn(),
      commitEditListTitle: jest.fn(),
      startEditListTitle: jest.fn(),
      listTitleInputRef: { current: null },
    };

    const result = createTodoListDetailViewStateResult({
      detailComputed,
      detailEditing,
    });

    expect(result).toEqual({
      ...detailComputed,
      ...detailEditing,
    });
  });
});
