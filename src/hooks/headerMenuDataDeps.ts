import type { AppSettings } from "@/types/routine";
import type { HeaderTodoList } from "@/hooks/headerTodoList";

/** ヘッダーメニューが設定と Todo リストを読むための操作 */
export type HeaderMenuDataDeps = {
  getSettings: () => {
    visibleFeatures?: AppSettings["visibleFeatures"];
    menuOrder?: string[];
  };
  getTodoLists: () => HeaderTodoList[];
  getSelectedTodoListId: () => string | null;
  setSelectedTodoListId: (id: string) => void;
};
