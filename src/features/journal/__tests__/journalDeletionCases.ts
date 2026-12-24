export const checkJournalDeletion = ({
  deleteJournalEntryAndReload,
}: Pick<
  typeof import("../journalMutationActions"),
  "deleteJournalEntryAndReload"
>) => {
  it("削除確認で同意したときだけ削除して再読込する", () => {
    const deleteEntry = jest.fn();
    const reloadData = jest.fn();
    const confirmFn = jest.fn(() => true);

    expect(
      deleteJournalEntryAndReload({
        entryId: "entry-1",
        confirmMessage: "delete?",
        deleteEntry,
        reloadData,
        confirmFn,
      }),
    ).toBe(true);
    expect(deleteEntry).toHaveBeenCalledWith("entry-1");
    expect(reloadData).toHaveBeenCalled();
  });
  it("削除確認で拒否したときは何もしない", () => {
    const deleteEntry = jest.fn();
    const reloadData = jest.fn();

    expect(
      deleteJournalEntryAndReload({
        entryId: "entry-1",
        confirmMessage: "delete?",
        deleteEntry,
        reloadData,
        confirmFn: jest.fn(() => false),
      }),
    ).toBe(false);
    expect(deleteEntry).not.toHaveBeenCalled();
    expect(reloadData).not.toHaveBeenCalled();
  });
};
