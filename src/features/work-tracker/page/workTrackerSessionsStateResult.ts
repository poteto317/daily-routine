import type { WorkSessionsByTemplate } from "@/lib/storage";
import type { WorkSession } from "@/types/routine";

type WorkTrackerSessionsStateResultInput = {
  sessions: WorkSession[];
  sessionsByTemplate: WorkSessionsByTemplate;
  setSessions: (sessions: WorkSession[]) => void;
};

export const createWorkTrackerSessionsStateResult = ({
  sessions,
  sessionsByTemplate,
  setSessions,
}: WorkTrackerSessionsStateResultInput) => ({
  sessions,
  sessionsByTemplate,
  setSessions,
});
