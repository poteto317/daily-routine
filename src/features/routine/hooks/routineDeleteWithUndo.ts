import { deleteWithUndo } from "@/lib/undo";
import days from "@/config/locales/days.ja.json";
import type { Routine } from "@/types/routine";
import { getDailyProgress, saveDailyProgress } from "../storage";
import { STORAGE_KEY_ROUTINES } from "../storageKeys";
import texts from "../locales/ja.json";
import { publishRoutines } from "./routinePersistenceSync";

/** 削除した後に「元に戻す」と一緒に出す文言。曜日違いをまとめて消したときは曜日も出す */
export const buildRoutineDeletedMessage = (targets: Routine[]): string => {
  const labels = targets.map(({ daysOfWeek }) => days[daysOfWeek[0]]?.label);
  const daysText = targets.length > 1 ? `（${labels.join("・")}）` : "";
  return (
    texts.deletedTemplate
      .replace("{days}", daysText)
      // 名前は利用者の入力なので最後に入れる（名前中の {days} を展開しない）
      .replace("{title}", () => targets[0].title)
  );
};

/**
 * 消すルーティンの今日の完了を控え、進捗と当日の履歴へ戻す関数を返す。
 *
 * 消している間に別のルーティンの完了を切り替えると、進捗と履歴は、消したルーティンを除いて作り直される。
 * 日をまたいで進捗が新しい日に変わっていたら、何もしない。
 */
const captureTodayCompletion = (targets: Routine[]): (() => void) => {
  const captured = getDailyProgress();
  const completedIds = targets
    .map(({ id }) => id)
    .filter((id) => captured?.completedRoutineIds.includes(id));

  return () => {
    const progress = getDailyProgress();
    if (!captured || progress?.date !== captured.date) return;

    saveDailyProgress({
      ...progress,
      completedRoutineIds: [
        ...new Set([...progress.completedRoutineIds, ...completedIds]),
      ],
    });
  };
};

/** ルーティン（グループなら曜日違いもまとめて）を削除し、元に戻せるように知らせる */
export const deleteRoutineWithUndo = (params: {
  routine?: Routine;
  routines: Routine[];
  deleteRoutine: (id: string) => void;
  deleteRoutineGroup: (groupId: string) => void;
}): void => {
  const { routine, routines, deleteRoutine, deleteRoutineGroup } = params;
  if (!routine) return;

  const { id, groupId } = routine;
  const targets = groupId
    ? routines.filter((candidate) => candidate.groupId === groupId)
    : [routine];
  const restoreCompletion = captureTodayCompletion(targets);

  deleteWithUndo<Routine[]>({
    key: STORAGE_KEY_ROUTINES,
    message: buildRoutineDeletedMessage(targets),
    remove: () => (groupId ? deleteRoutineGroup(groupId) : deleteRoutine(id)),
    onRestored: (restored) => {
      // 画面は進捗も読み直すので、知らせる前に完了を戻す
      restoreCompletion();
      publishRoutines(restored);
    },
  });
};
