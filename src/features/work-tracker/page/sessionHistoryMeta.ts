import { MOOD_OPTIONS, type WorkSession } from "@/types/routine";

type SessionStats = {
  count: number;
  bestDuration: number;
};

export const findMoodOption = (mood: WorkSession["mood"]) => {
  return MOOD_OPTIONS.find((option) => option.value === mood);
};

export const isSessionImprovement = (
  session: WorkSession,
  sessionsNewestFirst: readonly WorkSession[],
): boolean => {
  const sessionIndex = sessionsNewestFirst.findIndex(
    (item) => item.id === session.id,
  );
  if (sessionIndex === -1) return false;

  const previousSession = sessionsNewestFirst[sessionIndex + 1];
  if (!previousSession) return false;

  return (session.duration || 0) < (previousSession.duration || Infinity);
};

export const isSessionNewRecord = (
  session: WorkSession,
  stats: SessionStats,
): boolean => {
  return (session.duration || 0) === stats.bestDuration && stats.count > 1;
};
