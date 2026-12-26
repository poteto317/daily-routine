import { useJstTodayKey } from "@/hooks/useToday";
import { createJournalPageActionBindings } from "./journalPageActionBindings";
import { createJournalPageStateResult } from "./journalPageStateResult";
import { useJournalPageActions } from "./useJournalPageActions";
import { useJournalPageDataState } from "./useJournalPageDataState";
import { useJournalPageFormState } from "./useJournalPageFormState";

export const useJournalPageState = () => {
  // useJstTodayKey は描画のたびに今日を取り直す（React Compiler で固定されない）。
  // 開いたまま日をまたいでも、入力のたびに max と見出しが追いつく
  const today = useJstTodayKey();
  const {
    initialState,
    sortedEntries,
    setSortedEntries,
    setTodayEntry,
    todayEntry,
  } = useJournalPageDataState();
  const {
    contentInput,
    dateInput,
    editingEntry,
    openEditForm,
    setEditingEntry,
    showForm,
    titleInput,
    handleCancelForm,
    handleContentChange,
    handleDateChange,
    handleTitleChange,
    openForm,
    setContentInput,
    setDateInput,
    setShowForm,
    setTitleInput,
  } = useJournalPageFormState(initialState);

  const { handleDeleteEntry, handleSaveEntry, handleUpdateEntry } =
    useJournalPageActions(
      createJournalPageActionBindings({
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
      }),
    );

  return createJournalPageStateResult({
    contentInput,
    dateInput,
    editingEntry,
    openEditForm,
    sortedEntries,
    showForm,
    titleInput,
    today,
    todayEntry,
    handleCancelForm,
    handleContentChange,
    handleDateChange,
    handleDeleteEntry,
    handleSaveEntry,
    handleTitleChange,
    handleUpdateEntry,
    openForm,
    setEditingEntry,
  });
};
