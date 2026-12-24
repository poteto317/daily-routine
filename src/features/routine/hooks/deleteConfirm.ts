import { type Routine } from "@/types/routine";

import { WEEKDAY_LABELS } from "@/config/weekdays";

/** ルーティン削除の確認ダイアログを表示し、結果を返す */
export const confirmDeleteRoutine = (
  routine: Routine,
  allRoutines: Routine[],
): boolean => {
  const group = routine.groupId
    ? allRoutines.filter((r) => r.groupId === routine.groupId)
    : [routine];
  const days = group.map((r) => WEEKDAY_LABELS[r.daysOfWeek[0]]).join(", ");
  const message =
    group.length > 1
      ? `「${routine.title}」(${days})を削除してもよろしいですか？`
      : `このルーティンを削除してもよろしいですか？`;
  return confirm(message);
};
