import type { WorkSession } from "@/types/routine";
import { calculateSessionStats } from "@/lib/storage/core";
import { getSessionsByWorkName } from "./storageSessions";

/** 新しい順に並べた 1 つのテンプレートの記録から、統計を求める。 */
export const calculateTemplateStats = (sessions: readonly WorkSession[]) =>
  calculateSessionStats(sessions.map((session) => session.duration || 0));

export const getWorkNameStats = (workName: string) => {
  const durations = getSessionsByWorkName(workName).map(
    (session) => session.duration || 0,
  );
  return calculateSessionStats(durations);
};
