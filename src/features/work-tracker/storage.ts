export {
  getWorkTemplates,
  saveWorkTemplates,
  getWorkSessionHistory,
  saveWorkSessionHistory,
} from "./storageData";
export {
  addWorkTemplate,
  updateWorkTemplateLastUsed,
  getOrCreateWorkTemplate,
} from "./storageTemplates";
export {
  getTodayWorkSessions,
  addWorkSession,
  deleteWorkSession,
  getSessionsByTemplate,
  type WorkSessionsByTemplate,
} from "./storageSessions";
export { calculateTemplateStats } from "./storageStats";
