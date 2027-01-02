import texts from "./locales/ja.json";

export const buildWorkoutRecordDeletedMessage = (
  exerciseName: string,
): string =>
  texts.page.recordDeletedTemplate.replace("{name}", () => exerciseName);
