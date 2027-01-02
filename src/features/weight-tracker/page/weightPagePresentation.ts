import texts from "../locales/ja.json";

export const WEIGHT_TRACKER_PAGE_TEXT = {
  title: texts.page.title,
} as const;

export const WEIGHT_TRACKER_MESSAGES = {
  alertInvalidWeight: texts.page.alertInvalidWeight,
  recordDeleted: (date: string) =>
    texts.page.recordDeletedTemplate.replace("{date}", date),
} as const;
