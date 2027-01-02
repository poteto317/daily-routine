import type { JournalEntry } from "@/types/routine";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import {
  deleteJournalEntry,
  getJournalHistory,
  saveJournalEntry,
} from "../storage";
import { STORAGE_KEY_JOURNAL } from "../storageKeys";

const DATE = "2024-01-12";
const entry: JournalEntry = {
  id: "entry-1",
  date: DATE,
  title: "題",
  content: "本文",
  createdAt: "2024-01-12T00:00:00.000Z",
  updatedAt: "2024-01-12T00:00:00.000Z",
};

export const checkJournalDeletion = ({
  deleteJournalEntryAndReload,
}: Pick<
  typeof import("../journalMutationActions"),
  "deleteJournalEntryAndReload"
>) => {
  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
  });

  const deleteStored = (stored: unknown) => {
    setStorageItem(STORAGE_KEY_JOURNAL, stored);
    const reloadData = jest.fn();
    deleteJournalEntryAndReload({
      entryId: entry.id,
      message: "削除しました",
      deleteEntry: deleteJournalEntry,
      reloadData,
    });
    expect(getJournalHistory()).toEqual({});
    expect(reloadData).toHaveBeenCalledTimes(1);
    expect(getUndoOffer()?.message).toBe("削除しました");
    return reloadData;
  };

  it.each([
    ["今の形式", { [DATE]: [entry] }],
    ["旧形式（日付の下が 1 件のオブジェクト）", { [DATE]: entry }],
  ])("%sの記録を削除して再読込し、元に戻せる", (_label, stored) => {
    const reloadData = deleteStored(stored);

    expect(getUndoOffer()?.undo()).toBe("restored");

    expect(getStorageItem(STORAGE_KEY_JOURNAL, null)).toEqual(stored);
    expect(reloadData).toHaveBeenCalledTimes(2);
  });

  it("旧形式の記録を消した日に別の記録を足しても、両方残して元に戻す", () => {
    deleteStored({ [DATE]: entry });
    saveJournalEntry(DATE, "後から", "足した記録");

    expect(getUndoOffer()?.undo()).toBe("restored");

    expect(getJournalHistory()[DATE]).toEqual([
      entry,
      expect.objectContaining({ title: "後から" }),
    ]);
  });
};
