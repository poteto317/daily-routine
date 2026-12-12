import { mapTodoListDetailViewSections } from "../mapTodoListDetailViewSections";

type TodoListDetailComposition = Parameters<
  typeof mapTodoListDetailViewSections
>[0];
import type { TodoListDetailViewProps } from "../TodoListDetailView";

const list = {
  id: "list-1",
  title: "Inbox",
  items: [],
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
};

const categories = [{ id: "cat-1", name: "Work", color: "#000" }] as never;

const viewProps = {
  list,
  categories,
  clipboardItems: [{ id: "c-1" }, { id: "c-2" }],
  onAddItemAction: jest.fn(),
  onToggleItemAction: jest.fn(),
  onDeleteItemAction: jest.fn(),
  onIndentItemAction: jest.fn(),
  onOutdentItemAction: jest.fn(),
  onReorderItemsAction: jest.fn(),
  onUpdateItemTitleAction: jest.fn(),
  onUpdateListTitleAction: jest.fn(),
  onUpdateItemBgColorAction: jest.fn(),
  onUpdateAllItemsBgColorAction: jest.fn(),
  onCutItemsAction: jest.fn(),
  onPasteItemsAction: jest.fn(),
  onSetClipboardAction: jest.fn(),
  onClearClipboardAction: jest.fn(),
  onUpdateListAddItemPositionAction: jest.fn(),
  onUpdateListHideCompletedAction: jest.fn(),
  onUpdateItemCategoryAction: jest.fn(),
  historyControls: "history",
} as unknown as TodoListDetailViewProps;

const handleUpdateAllItemsBgColor = jest.fn();
const setInputText = jest.fn();
const handleAdd = jest.fn();
const startEditListTitle = jest.fn();

const composition = {
  selection: {
    selectedItemIds: new Set(["item-1", "item-2"]),
    toggleSelectItem: jest.fn(),
    clearSelection: jest.fn(),
    hasSelection: true,
    handleCut: jest.fn(),
    handlePaste: jest.fn(),
  },
  hasClipboard: true,
  viewState: {
    hideCompleted: true,
    categoryLookup: new Map(),
    collapsedItemIds: new Set<string>(),
    editingItemId: null,
    editingItemTitle: "",
    editingListTitle: true,
    editingListTitleValue: "Edited",
    inputRef: { current: null },
    inputText: "next",
    listTitleInputRef: { current: null },
    progress: { completed: 1, total: 2, percentage: 50 },
    visibleItems: [],
    setEditingItemTitle: jest.fn(),
    setEditingListTitleValue: jest.fn(),
    setInputText,
    cancelEditItem: jest.fn(),
    cancelEditListTitle: jest.fn(),
    commitEditItem: jest.fn(),
    commitEditListTitle: jest.fn(),
    handleAdd,
    startEditItem: jest.fn(),
    startEditListTitle,
    toggleCollapseItem: jest.fn(),
    toggleHideCompleted: jest.fn(),
  },
  uiControllers: {
    colorPicker: {
      colorPickerItemId: null,
      showBulkColorPicker: false,
      toggleItemColorPicker: jest.fn(),
      closeItemColorPicker: jest.fn(),
      toggleBulkColorPicker: jest.fn(),
      closeBulkColorPicker: jest.fn(),
    },
    itemMenu: {
      itemMenuItemId: null,
      toggleItemMenu: jest.fn(),
      closeItemMenu: jest.fn(),
    },
  },
  interactionMode: {
    inlineInsert: {
      insertAfterId: null,
      inlineInputText: "",
      setInlineInputText: jest.fn(),
      openInlineInsert: jest.fn(),
      closeInlineInsert: jest.fn(),
      handleInlineAdd: jest.fn(),
    },
    dnd: {
      activeId: null,
      sensors: [],
      handleDragStart: jest.fn(),
      handleDragEnd: jest.fn(),
      handleDragCancel: jest.fn(),
    },
    activeItem: null,
    sortModeActive: false,
  },
  toolbar: {
    hasCompletedItems: true,
    handleUpdateAllItemsBgColor,
    handleToggleAddItemPosition: jest.fn(),
  },
} as unknown as TodoListDetailComposition;

describe("mapTodoListDetailViewSections", () => {
  const sections = mapTodoListDetailViewSections(composition, viewProps);

  it("viewState.progress を chrome.progress の completed/total/percentage にする", () => {
    expect(sections.chrome.progress).toEqual({
      completed: 1,
      total: 2,
      percentage: 50,
    });
  });

  it("viewState.hideCompleted を chrome.toolbar.hideCompleted にする", () => {
    expect(sections.chrome.toolbar.hideCompleted).toBe(true);
  });

  it("toolbar.handleUpdateAllItemsBgColor を onUpdateAllItemsBgColorAction にする", () => {
    expect(sections.chrome.toolbar.onUpdateAllItemsBgColorAction).toBe(
      handleUpdateAllItemsBgColor,
    );
  });

  it("historyControls を toolbar に載せる", () => {
    expect(sections.chrome.toolbar.historyControls).toBe("history");
  });

  it("selection と clipboard と onClearClipboardAction を statusBar に載せる", () => {
    expect(sections.chrome.statusBar.hasSelection).toBe(true);
    expect(sections.chrome.statusBar.clipboardCount).toBe(2);
    expect(sections.chrome.statusBar.onClearClipboardAction).toBe(
      viewProps.onClearClipboardAction,
    );
  });

  it("list と title 編集系を chrome.header に載せる", () => {
    expect(sections.chrome.header.list).toBe(list);
    expect(sections.chrome.header.editingListTitle).toBe(true);
    expect(sections.chrome.header.editingListTitleValue).toBe("Edited");
    expect(sections.chrome.header.onStartEditListTitleAction).toBe(
      startEditListTitle,
    );
  });

  it("categories を body.sortableItems.categories に載せる", () => {
    expect(sections.body.sortableItems.categories).toBe(categories);
  });

  it("item 系ハンドラを body.sortableItems の Action キーに載せる", () => {
    expect(sections.body.sortableItems.onToggleItemAction).toBe(
      viewProps.onToggleItemAction,
    );
    expect(sections.body.sortableItems.onDeleteItemAction).toBe(
      viewProps.onDeleteItemAction,
    );
    expect(sections.body.sortableItems.onIndentItemAction).toBe(
      viewProps.onIndentItemAction,
    );
    expect(sections.body.sortableItems.onOutdentItemAction).toBe(
      viewProps.onOutdentItemAction,
    );
    expect(sections.body.sortableItems.onUpdateItemBgColorAction).toBe(
      viewProps.onUpdateItemBgColorAction,
    );
    expect(sections.body.sortableItems.onUpdateItemCategoryAction).toBe(
      viewProps.onUpdateItemCategoryAction,
    );
  });

  it("addForm の input と Action キーを viewState から載せる", () => {
    expect(sections.body.addForm.inputRef).toBe(composition.viewState.inputRef);
    expect(sections.body.addForm.inputText).toBe("next");
    expect(sections.body.addForm.onChangeTextAction).toBe(setInputText);
    expect(sections.body.addForm.onAddAction).toBe(handleAdd);
  });
});
