import type { Routine } from "@/types/routine";

export { VALID_PAGES, type PageType } from "@/types/pageType";

/** ルーティンデータ（ID・タイムスタンプを除く） */
export type RoutineData = Omit<Routine, "id" | "createdAt" | "updatedAt">;

/** ルーティンCRUD操作のインターフェース */
export interface RoutineCrudOps {
  routines: Routine[];
  addRoutine: (data: RoutineData) => void;
  updateRoutine: (id: string, data: RoutineData) => void;
  deleteRoutine: (id: string) => void;
  deleteRoutineGroup: (groupId: string) => void;
}
