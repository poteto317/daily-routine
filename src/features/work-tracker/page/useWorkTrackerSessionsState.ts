import { useCallback, useState } from "react";
import { getSessionsByTemplate, getTodayWorkSessions } from "@/lib/storage";
import type { WorkSession } from "@/types/routine";
import { createWorkTrackerSessionsStateResult } from "./workTrackerSessionsStateResult";

export const useWorkTrackerSessionsState = () => {
  const [sessions, setTodaySessions] = useState<WorkSession[]>(() =>
    getTodayWorkSessions(),
  );
  const [sessionsByTemplate, setSessionsByTemplate] = useState(() =>
    getSessionsByTemplate(),
  );
  /** 追加・削除を保存した後に呼ぶ。統計に使う履歴も読み直す。 */
  const setSessions = useCallback((nextSessions: WorkSession[]) => {
    setTodaySessions(nextSessions);
    setSessionsByTemplate(getSessionsByTemplate());
  }, []);

  return createWorkTrackerSessionsStateResult({
    sessions,
    sessionsByTemplate,
    setSessions,
  });
};
