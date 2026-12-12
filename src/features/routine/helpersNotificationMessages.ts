import texts from "./locales/ja.json";

export const ROUTINE_NOTIFICATION_MESSAGES = {
  title: texts.notification.title,
} as const;

export const getRoutineNotificationBody = (routineTitle: string): string => {
  return texts.notification.bodyTemplate.replace(
    "{routineTitle}",
    routineTitle,
  );
};
