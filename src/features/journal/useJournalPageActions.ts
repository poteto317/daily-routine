import type { JournalPageActionBindings } from "./journalPageActionBindings";
import { createJournalPageActionsResult } from "./journalPageActionsResult";
import { useJournalPageMutationActions } from "./useJournalPageMutationActions";
import { useJournalPageReloadAction } from "./useJournalPageReloadAction";

export const useJournalPageActions = ({
  titleInput,
  contentInput,
  dateInput,
  editingEntry,
  handleCancelForm,
  setTodayEntry,
  setTitleInput,
  setContentInput,
  setDateInput,
  setSortedEntries,
  setShowForm,
}: JournalPageActionBindings) => {
  const { loadData, loadEntries } = useJournalPageReloadAction({
    setTodayEntry,
    setTitleInput,
    setContentInput,
    setDateInput,
    setSortedEntries,
  });
  const { handleDeleteEntry, handleSaveEntry, handleUpdateEntry } =
    useJournalPageMutationActions({
      titleInput,
      contentInput,
      dateInput,
      editingEntry,
      setShowForm,
      closeForm: handleCancelForm,
      loadData,
      loadEntries,
    });

  return createJournalPageActionsResult({
    handleDeleteEntry,
    handleSaveEntry,
    handleUpdateEntry,
  });
};
