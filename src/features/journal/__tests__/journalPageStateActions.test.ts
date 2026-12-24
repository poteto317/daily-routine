import { checkJournalReload } from "./journalReloadCase";
import { checkJournalDeleteHandler } from "./journalDeleteHandlerCases";
import journalTexts from "../locales/ja.json";
import {
  createCancelJournalFormHandler,
  createDeleteJournalEntryHandler,
  createLoadJournalDataAction,
  createOpenJournalFormAction,
  createSaveJournalEntryHandler,
} from "../journalPageStateActions";
import {
  createCanceledJournalFormState,
  createOpenedJournalFormState,
} from "../journalViewStateActions";
import { saveJournalEntryAndReload } from "../journalMutationActions";
import { saveJournalEntry } from "../storage";

jest.mock("../helpers", () => ({
  confirmDeleteEntry: jest.fn(),
}));

jest.mock("../journalViewStateActions", () => ({
  createCanceledJournalFormState: jest.fn(),
  createOpenedJournalFormState: jest.fn(),
  createReloadedJournalViewState: jest.fn(),
}));

jest.mock("../journalMutationActions", () => ({
  deleteJournalEntryAndReload: jest.fn(),
  saveJournalEntryAndReload: jest.fn(),
}));

jest.mock("../storage", () => ({
  deleteJournalEntry: jest.fn(),
  getJournalHistory: jest.fn(),
  getTodayJournalEntry: jest.fn(),
  saveJournalEntry: jest.fn(),
}));

describe("journalPageStateActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("load action が storage と view state をつないで setter に反映する", () => {
    checkJournalReload(createLoadJournalDataAction);
  });

  it("cancel handler がフォーム入力を空に戻す", () => {
    const canceledState = {
      titleInput: "",
      contentInput: "",
      dateInput: null,
      showForm: false,
    };
    const setTitleInput = jest.fn();
    const setContentInput = jest.fn();
    const setDateInput = jest.fn();
    const setShowForm = jest.fn();
    const setEditingEntry = jest.fn();

    (createCanceledJournalFormState as jest.Mock).mockReturnValue(
      canceledState,
    );

    createCancelJournalFormHandler({
      setTitleInput,
      setContentInput,
      setDateInput,
      setShowForm,
      setEditingEntry,
    })();

    expect(createCanceledJournalFormState).toHaveBeenCalledWith();
    expect(setTitleInput).toHaveBeenCalledWith("");
    expect(setContentInput).toHaveBeenCalledWith("");
    expect(setDateInput).toHaveBeenCalledWith(null);
    expect(setShowForm).toHaveBeenCalledWith(false);
  });

  checkJournalDeleteHandler({ createDeleteJournalEntryHandler });

  it("save handler が既定文言と保存処理を組み立てる", () => {
    const reloadData = jest.fn();
    const closeForm = jest.fn();
    const getToday = jest.fn(() => "2024-01-12");

    (saveJournalEntryAndReload as jest.Mock).mockReturnValue(true);

    const result = createSaveJournalEntryHandler({
      getToday,
      dateInput: null,
      titleInput: " タイトル ",
      contentInput: " 本文 ",
      reloadData,
      closeForm,
    })();

    expect(result).toBe(true);
    expect(getToday).toHaveBeenCalledTimes(1);
    expect(saveJournalEntryAndReload).toHaveBeenCalledWith({
      today: "2024-01-12",
      date: "2024-01-12",
      titleInput: " タイトル ",
      contentInput: " 本文 ",
      defaultTitle: journalTexts.page.defaultTitle,
      alertMessage: journalTexts.page.alertMissingContent,
      dateAlertMessages: {
        invalid: journalTexts.page.alertInvalidDate,
        future: journalTexts.page.alertFutureDate,
      },
      saveEntry: saveJournalEntry,
      reloadData,
      closeForm,
    });
  });

  it("open action がフォームを開き入力と editingEntry をリセットする", () => {
    const canceledState = {
      titleInput: "",
      contentInput: "",
      dateInput: null,
      showForm: false,
    };
    const setTitleInput = jest.fn();
    const setContentInput = jest.fn();
    const setDateInput = jest.fn();
    const setShowForm = jest.fn();
    const setEditingEntry = jest.fn();

    (createCanceledJournalFormState as jest.Mock).mockReturnValue(
      canceledState,
    );
    (createOpenedJournalFormState as jest.Mock).mockReturnValue({
      showForm: true,
    });

    createOpenJournalFormAction({
      setTitleInput,
      setContentInput,
      setDateInput,
      setShowForm,
      setEditingEntry,
    })();

    expect(createCanceledJournalFormState).toHaveBeenCalled();
    expect(createOpenedJournalFormState).toHaveBeenCalled();
    expect(setTitleInput).toHaveBeenCalledWith("");
    expect(setContentInput).toHaveBeenCalledWith("");
    expect(setDateInput).toHaveBeenCalledWith(null);
    expect(setEditingEntry).toHaveBeenCalledWith(null);
    expect(setShowForm).toHaveBeenCalledWith(true);
  });
});
