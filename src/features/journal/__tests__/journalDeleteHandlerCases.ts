import { confirmDeleteEntry } from "../helpers";
import { deleteJournalEntryAndReload } from "../journalMutationActions";
import { deleteJournalEntry } from "../storage";

export const checkJournalDeleteHandler = ({
  createDeleteJournalEntryHandler,
}: Pick<
  typeof import("../journalPageMutationHandlers"),
  "createDeleteJournalEntryHandler"
>) => {
  it("delete handler が確認文言と再読込処理を組み立てる", () => {
    const reloadData = jest.fn();

    (confirmDeleteEntry as jest.Mock).mockReturnValue("delete?");
    (deleteJournalEntryAndReload as jest.Mock).mockReturnValue(true);

    const entry = {
      id: "entry-1",
      date: "2024-01-12",
      title: "title",
      content: "content",
      createdAt: "2024-01-12T00:00:00.000Z",
      updatedAt: "2024-01-12T00:00:00.000Z",
    };

    const result = createDeleteJournalEntryHandler({ reloadData })(entry);

    expect(result).toBe(true);
    expect(confirmDeleteEntry).toHaveBeenCalledWith("2024-01-12");
    expect(deleteJournalEntryAndReload).toHaveBeenCalledWith({
      entryId: "entry-1",
      confirmMessage: "delete?",
      deleteEntry: deleteJournalEntry,
      reloadData,
    });
  });
};
