import { act, renderHook } from "@testing-library/react";

jest.mock("../journalPageMutationHandlers", () => ({
  createDeleteJournalEntryHandler: jest.fn(),
}));

import { createDeleteJournalEntryHandler } from "../journalPageMutationHandlers";
import { useJournalDeleteEntryAction } from "../useJournalDeleteEntryAction";

describe("useJournalDeleteEntryAction", () => {
  it.each([
    ["ほかの記録を編集中なら、フォームを残す", "entry-2", 0],
    ["編集していなければ、フォームに触らない", undefined, 0],
    ["編集中の記録なら、フォームも閉じる", "entry-1", 1],
  ])("%s", (_label, editingEntryId, closed) => {
    const deleteAction = jest.fn();
    (createDeleteJournalEntryHandler as jest.Mock).mockReturnValue(
      deleteAction,
    );
    const closeForm = jest.fn();
    const loadEntries = jest.fn();
    const entry = {
      id: "entry-1",
      date: "2024-01-12",
      title: "t",
      content: "c",
      createdAt: "2024-01-12T00:00:00.000Z",
      updatedAt: "2024-01-12T00:00:00.000Z",
    };

    const { result } = renderHook(() =>
      useJournalDeleteEntryAction({
        editingEntryId,
        closeForm,
        loadEntries,
      }),
    );

    act(() => {
      result.current(entry);
    });

    expect(createDeleteJournalEntryHandler).toHaveBeenCalledWith({
      reloadData: loadEntries,
    });
    expect(deleteAction).toHaveBeenCalledWith(entry);
    expect(closeForm).toHaveBeenCalledTimes(closed);
  });
});
