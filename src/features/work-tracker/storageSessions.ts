import { type WorkSession } from "@/types/routine";
import { getTodayString } from "@/lib/storage/core";
import { getWorkSessionHistory, saveWorkSessionHistory } from "./storageData";

export const getTodayWorkSessions = (): WorkSession[] => {
  const history = getWorkSessionHistory();
  return history[getTodayString()] || [];
};

export const addWorkSession = (session: WorkSession): void => {
  const history = getWorkSessionHistory();
  const today = getTodayString();
  history[today] = history[today] || [];
  history[today].push(session);
  saveWorkSessionHistory(history);
};

export const updateWorkSession = (
  sessionId: string,
  updates: Partial<WorkSession>,
): void => {
  const history = getWorkSessionHistory();
  const today = getTodayString();
  if (!history[today]) return;
  const index = history[today].findIndex((session) => session.id === sessionId);
  if (index === -1) return;
  history[today][index] = { ...history[today][index], ...updates };
  saveWorkSessionHistory(history);
};

export const deleteWorkSession = (sessionId: string): void => {
  const history = getWorkSessionHistory();
  const today = getTodayString();
  if (!history[today]) return;
  history[today] = history[today].filter((session) => session.id !== sessionId);
  saveWorkSessionHistory(history);
};

const sortNewestFirst = (sessions: WorkSession[]): WorkSession[] =>
  sessions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

export const getAllWorkSessions = (): WorkSession[] =>
  sortNewestFirst(Object.values(getWorkSessionHistory()).flat());

/** テンプレートの ID ごとに、新しい順に並べた記録。 */
export type WorkSessionsByTemplate = ReadonlyMap<
  string,
  readonly WorkSession[]
>;

/**
 * 全履歴を 1 回だけ読み、テンプレートごとに分ける。
 * 中身の壊れた日や記録は、ここでだけ除く。getWorkSessionHistory で除くと、
 * 読んだ全体を書き戻す追加・削除のときに、保存データからも消えてしまう。
 */
export const getSessionsByTemplate = (): WorkSessionsByTemplate => {
  const sessions = Object.values(getWorkSessionHistory())
    .filter((day) => Array.isArray(day))
    .flat()
    .filter((session) => typeof session === "object" && session !== null);
  const sessionsByTemplate = new Map<string, WorkSession[]>();
  sortNewestFirst(sessions).forEach((session) => {
    const templateSessions = sessionsByTemplate.get(session.workTemplateId);
    if (templateSessions) templateSessions.push(session);
    else sessionsByTemplate.set(session.workTemplateId, [session]);
  });
  return sessionsByTemplate;
};

export const getSessionsByWorkName = (workName: string): WorkSession[] => {
  return getAllWorkSessions().filter(
    (session) => session.workName === workName,
  );
};
