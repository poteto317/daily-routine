export { WorkTrackerPage } from "./WorkTrackerPage";
export {
  getWorkTemplates,
  saveWorkTemplates,
  addWorkTemplate,
  updateWorkTemplateLastUsed,
  getOrCreateWorkTemplate,
  getWorkSessionHistory,
  saveWorkSessionHistory,
  getTodayWorkSessions,
  addWorkSession,
  deleteWorkSession,
  getSessionsByTemplate,
  calculateTemplateStats,
  type WorkSessionsByTemplate,
} from "./storage";
