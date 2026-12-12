import type { TodoListDetailViewProps } from "./TodoListDetailView";
import type { TodoListHeaderProps } from "./TodoListHeader";
import type { TodoListProgressBarProps } from "./TodoListProgressBar";
import type { TodoListToolbarProps } from "./TodoListToolbar";
import type { TodoListActionStatusBarProps } from "./TodoListActionStatusBar";
import type { TodoListSortableItemsProps } from "./TodoListSortableItems";
import type { TodoListAddFormProps } from "./TodoListAddForm";
import type { useTodoListDetailViewComposition } from "./useTodoListDetailViewComposition";

/** composition フックの戻り値。mapper は実行時にフックを import しない。 */
export type TodoListDetailComposition = ReturnType<
  typeof useTodoListDetailViewComposition
>;

export type TodoListDetailChromeProps = {
  header: TodoListHeaderProps;
  progress: TodoListProgressBarProps;
  toolbar: TodoListToolbarProps;
  statusBar: TodoListActionStatusBarProps;
};

export type TodoListDetailBodyProps = {
  sortableItems: TodoListSortableItemsProps;
  addForm: TodoListAddFormProps;
};

/** composition と view props から、Chrome 各子へ渡す props を組み立てる。 */
export const mapTodoListDetailChromeProps = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
): TodoListDetailChromeProps => {
  const { viewState, uiControllers, toolbar, selection } = composition;
  return {
    header: {
      list: props.list,
      editingListTitle: viewState.editingListTitle,
      editingListTitleValue: viewState.editingListTitleValue,
      listTitleInputRef: viewState.listTitleInputRef,
      onChangeListTitleValueAction: viewState.setEditingListTitleValue,
      onCommitEditListTitleAction: viewState.commitEditListTitle,
      onCancelEditListTitleAction: viewState.cancelEditListTitle,
      onStartEditListTitleAction: viewState.startEditListTitle,
    },
    progress: viewState.progress,
    toolbar: {
      items: props.list.items,
      addItemPosition: props.list.addItemPosition,
      hideCompleted: viewState.hideCompleted,
      showBulkColorPicker: uiControllers.colorPicker.showBulkColorPicker,
      hasCompletedItems: toolbar.hasCompletedItems,
      onToggleBulkColorPickerAction:
        uiControllers.colorPicker.toggleBulkColorPicker,
      onCloseBulkColorPickerAction:
        uiControllers.colorPicker.closeBulkColorPicker,
      onUpdateAllItemsBgColorAction: toolbar.handleUpdateAllItemsBgColor,
      onToggleListAddItemPositionAction: toolbar.handleToggleAddItemPosition,
      onToggleHideCompletedAction: viewState.toggleHideCompleted,
      historyControls: props.historyControls,
    },
    statusBar: {
      hasSelection: selection.hasSelection,
      hasClipboard: composition.hasClipboard,
      selectedCount: selection.selectedItemIds.size,
      clipboardCount: props.clipboardItems.length,
      onCutAction: selection.handleCut,
      onClearSelectionAction: selection.clearSelection,
      onPasteAction: selection.handlePaste,
      onClearClipboardAction: props.onClearClipboardAction,
    },
  };
};

/** 一覧の表示・DnD・インライン挿入に必要な sortableItems props を組み立てる。 */
const mapSortableListInteractionProps = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
) => {
  const { viewState, interactionMode, selection } = composition;
  const { inlineInsert, dnd } = interactionMode;
  return {
    list: props.list,
    visibleItems: viewState.visibleItems,
    hideCompleted: viewState.hideCompleted,
    categories: props.categories,
    categoryLookup: viewState.categoryLookup,
    sortModeActive: interactionMode.sortModeActive,
    activeId: dnd.activeId,
    activeItem: interactionMode.activeItem,
    selectedItemIds: selection.selectedItemIds,
    collapsedItemIds: viewState.collapsedItemIds,
    insertAfterId: inlineInsert.insertAfterId,
    inlineInputText: inlineInsert.inlineInputText,
    sensors: dnd.sensors,
    onDragStartAction: dnd.handleDragStart,
    onDragEndAction: dnd.handleDragEnd,
    onDragCancelAction: dnd.handleDragCancel,
    onSetInlineInputTextAction: inlineInsert.setInlineInputText,
    onHandleInlineAddAction: inlineInsert.handleInlineAdd,
    onCloseInlineInsertAction: inlineInsert.closeInlineInsert,
    onOpenInlineInsertAction: inlineInsert.openInlineInsert,
  };
};

/** アイテム編集・選択・メニュー用の sortableItems props を組み立てる。 */
const mapSortableItemActionProps = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
) => {
  const { viewState, uiControllers, selection } = composition;
  return {
    editingItemId: viewState.editingItemId,
    editingItemTitle: viewState.editingItemTitle,
    setEditingItemTitleAction: viewState.setEditingItemTitle,
    commitEditItemAction: viewState.commitEditItem,
    cancelEditItemAction: viewState.cancelEditItem,
    startEditItemAction: viewState.startEditItem,
    toggleSelectItemAction: selection.toggleSelectItem,
    toggleCollapseItemAction: viewState.toggleCollapseItem,
    onUpdateItemBgColorAction: props.onUpdateItemBgColorAction,
    onUpdateItemCategoryAction: props.onUpdateItemCategoryAction,
    onToggleItemAction: props.onToggleItemAction,
    onDeleteItemAction: props.onDeleteItemAction,
    onIndentItemAction: props.onIndentItemAction,
    onOutdentItemAction: props.onOutdentItemAction,
    itemMenuItemId: uiControllers.itemMenu.itemMenuItemId,
    toggleItemMenuAction: uiControllers.itemMenu.toggleItemMenu,
    closeItemMenuAction: uiControllers.itemMenu.closeItemMenu,
  };
};

/** composition と view props から TodoListSortableItems の props を組み立てる。 */
export const mapTodoListDetailSortableItemsProps = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
): TodoListSortableItemsProps => ({
  ...mapSortableListInteractionProps(composition, props),
  ...mapSortableItemActionProps(composition, props),
});

/** viewState から追加フォームの props を組み立てる。 */
export const mapTodoListDetailAddFormProps = (
  composition: TodoListDetailComposition,
): TodoListAddFormProps => ({
  inputRef: composition.viewState.inputRef,
  inputText: composition.viewState.inputText,
  onChangeTextAction: composition.viewState.setInputText,
  onAddAction: composition.viewState.handleAdd,
});

/** Body の sortableItems と addForm の props をまとめる。 */
export const mapTodoListDetailBodyProps = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
): TodoListDetailBodyProps => ({
  sortableItems: mapTodoListDetailSortableItemsProps(composition, props),
  addForm: mapTodoListDetailAddFormProps(composition),
});

/** Chrome と Body のセクション props をまとめて返す。 */
export const mapTodoListDetailViewSections = (
  composition: TodoListDetailComposition,
  props: TodoListDetailViewProps,
) => ({
  chrome: mapTodoListDetailChromeProps(composition, props),
  body: mapTodoListDetailBodyProps(composition, props),
});
