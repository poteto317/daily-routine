import type { TodoListDetailViewProps } from "./TodoListDetailView";
import type { UseTodoListDetailViewCompositionParams } from "./useTodoListDetailViewComposition";

/** View の Action 付き props を composition フックの引数名へ写す。 */
export const toTodoListDetailCompositionParams = (
  props: TodoListDetailViewProps,
): UseTodoListDetailViewCompositionParams => ({
  list: props.list,
  categories: props.categories,
  clipboardItems: props.clipboardItems,
  onAddItem: props.onAddItemAction,
  onUpdateItemTitle: props.onUpdateItemTitleAction,
  onUpdateListTitle: props.onUpdateListTitleAction,
  onCutItems: props.onCutItemsAction,
  onPasteItems: props.onPasteItemsAction,
  onSetClipboard: props.onSetClipboardAction,
  onClearClipboard: props.onClearClipboardAction,
  onReorderItems: props.onReorderItemsAction,
  onUpdateAllItemsBgColor: props.onUpdateAllItemsBgColorAction,
  onUpdateListAddItemPosition: props.onUpdateListAddItemPositionAction,
  onUpdateListHideCompleted: props.onUpdateListHideCompletedAction,
});
