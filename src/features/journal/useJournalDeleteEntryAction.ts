import { useCallback } from "react";
import type { JournalEntry } from "@/types/routine";
import { createDeleteJournalEntryHandler } from "./journalPageMutationHandlers";

type UseJournalDeleteEntryActionParams = {
  editingEntryId: string | undefined;
  closeForm: () => void;
  loadEntries: () => void;
};

export const useJournalDeleteEntryAction = ({
  editingEntryId,
  closeForm,
  loadEntries,
}: UseJournalDeleteEntryActionParams) => {
  return useCallback(
    (entry: JournalEntry) => {
      // 編集中の記録を消したら、フォームも閉じる。開いたままだと、元に戻した記録を別の内容で上書きできる
      if (entry.id === editingEntryId) closeForm();
      createDeleteJournalEntryHandler({
        reloadData: loadEntries,
      })(entry);
    },
    [closeForm, editingEntryId, loadEntries],
  );
};
