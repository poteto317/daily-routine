import type { WorkSession } from "@/types/routine";
import { calculateSessionStats } from "@/lib/storage/core";

/** 新しい順に並べた 1 つのテンプレートの記録から、統計を求める。 */
export const calculateTemplateStats = (sessions: readonly WorkSession[]) =>
  calculateSessionStats(sessions.map((session) => session.duration || 0));
