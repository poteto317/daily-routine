import type { Dispatch, SetStateAction } from "react";

type SetValue<T> = Dispatch<SetStateAction<T>>;

type JournalFormInputs = {
  titleInput: string;
  contentInput: string;
  dateInput: string | null;
};

export type JournalFormInputSetters = {
  setTitleInput: SetValue<string>;
  setContentInput: SetValue<string>;
  setDateInput: SetValue<string | null>;
};

/** フォームの入力をまとめて反映する。入力の項目を足すときは、ここに 1 か所だけ足す */
export const applyJournalFormInputs = (
  { setTitleInput, setContentInput, setDateInput }: JournalFormInputSetters,
  { titleInput, contentInput, dateInput }: JournalFormInputs,
): void => {
  setTitleInput(titleInput);
  setContentInput(contentInput);
  setDateInput(dateInput);
};
