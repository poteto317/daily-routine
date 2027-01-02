import texts from "./locales/ja.json";

export const buildItemDeletedMessage = (title: string): string =>
  texts.list.itemDeletedTemplate.replace("{title}", () => title);
