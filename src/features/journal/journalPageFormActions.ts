import type { Dispatch, SetStateAction } from "react";
import type { JournalEntry } from "@/types/routine";
import {
  applyJournalFormInputs,
  type JournalFormInputSetters,
} from "./journalFormInputs";
import {
  createCanceledJournalFormState,
  createEditingJournalFormState,
  createOpenedJournalFormState,
} from "./journalViewStateActions";

type SetValue<T> = Dispatch<SetStateAction<T>>;

type JournalFormSetters = JournalFormInputSetters & {
  setShowForm: SetValue<boolean>;
  setEditingEntry: SetValue<JournalEntry | null>;
};

export const createCancelJournalFormHandler = (params: JournalFormSetters) => {
  const { setShowForm, setEditingEntry } = params;

  return () => {
    const resetInputs = createCanceledJournalFormState();
    applyJournalFormInputs(params, resetInputs);
    setShowForm(resetInputs.showForm);
    setEditingEntry(null);
  };
};

export const createOpenJournalFormAction = (params: JournalFormSetters) => {
  const { setShowForm, setEditingEntry } = params;

  return () => {
    const resetState = createCanceledJournalFormState();
    applyJournalFormInputs(params, resetState);
    setEditingEntry(null);
    setShowForm(createOpenedJournalFormState().showForm);
  };
};

export const createOpenEditJournalFormAction = (params: JournalFormSetters) => {
  const { setShowForm, setEditingEntry } = params;

  return (entry: JournalEntry) => {
    const state = createEditingJournalFormState(entry);
    applyJournalFormInputs(params, state);
    // 同じ記録の「編集」を押し直しても編集欄へスクロールできるよう、参照を変える
    setEditingEntry({ ...state.editingEntry });
    setShowForm(state.showForm);
  };
};
