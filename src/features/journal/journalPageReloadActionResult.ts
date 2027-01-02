type JournalPageReloadActionResultArgs = {
  loadData: () => void;
  loadEntries: () => void;
};

export const createJournalPageReloadActionResult = ({
  loadData,
  loadEntries,
}: JournalPageReloadActionResultArgs) => {
  return { loadData, loadEntries };
};
