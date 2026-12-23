export {
  getWorkTemplates,
  saveWorkTemplates,
  getWorkSessionHistory,
  saveWorkSessionHistory,
} from "./storageData";
export {
  addWorkTemplate,
  updateWorkTemplate,
  updateWorkTemplateLastUsed,
  deleteWorkTemplate,
  getOrCreateWorkTemplate,
} from "./storageTemplates";
export {
  getTodayWorkSessions,
  addWorkSession,
  updateWorkSession,
  deleteWorkSession,
  getAllWorkSessions,
  getSessionsByTemplate,
  getSessionsByWorkName,
  type WorkSessionsByTemplate,
} from "./storageSessions";
export { calculateTemplateStats, getWorkNameStats } from "./storageStats";
