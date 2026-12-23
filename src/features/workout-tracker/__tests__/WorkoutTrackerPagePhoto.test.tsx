import { act, fireEvent, render, screen } from "@testing-library/react";
import { WorkoutTrackerPage } from "../WorkoutTrackerPage";
import { requestWorkoutExerciseIds } from "../photo/identifyWorkoutExerciseApi";
import { listWorkoutExercises } from "../storage";
import texts from "../locales/ja.json";

jest.mock("firebase/auth", () => ({
  onAuthStateChanged: jest.fn((_auth, listener) => {
    listener({ uid: "a", isAnonymous: false });
    return jest.fn();
  }),
}));
jest.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: true,
  getAuthInstance: jest.fn(() => ({})),
  isAppCheckReady: jest.fn(() => true),
}));
jest.mock("../photo/identifyWorkoutExerciseApi", () => ({
  requestWorkoutExerciseIds: jest.fn(),
}));
jest.mock("../photo/prepareWorkoutPhoto", () => ({
  ...jest.requireActual("../photo/prepareWorkoutPhoto"),
  prepareWorkoutPhoto: jest.fn(() => Promise.resolve("QUJD")),
}));

const request = requestWorkoutExerciseIds as jest.Mock;
const strength = () =>
  listWorkoutExercises().filter((exercise) => exercise.label === "strength");
const exerciseSelect = () =>
  screen.getByRole("combobox", { name: texts.form.exerciseNameLabel });
const selectPhoto = async () => {
  await act(async () => {
    fireEvent.change(screen.getByLabelText(texts.photo.chooseImage), {
      target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] },
    });
  });
};

const sentSignal = () => request.mock.calls[0][2] as AbortSignal;

/** 手で種目を選んで記録を追加する */
const addRecord = () => {
  fireEvent.change(screen.getByPlaceholderText(texts.form.weightPlaceholder), {
    target: { value: "60" },
  });
  fireEvent.change(screen.getByPlaceholderText(texts.form.repsPlaceholder), {
    target: { value: "10" },
  });
  fireEvent.click(screen.getByRole("button", { name: texts.form.addButton }));
};

const operations: [string, () => void][] = [
  [
    "ラベルを切り替えた",
    () =>
      fireEvent.click(
        screen.getByRole("radio", { name: texts.form.labelRunning }),
      ),
  ],
  [
    "種目を手で選んだ",
    () =>
      fireEvent.change(exerciseSelect(), {
        target: { value: strength()[2].id },
      }),
  ],
];

beforeEach(() => jest.clearAllMocks());

it("判定した種目を種目名の欄にセットする", async () => {
  const [first] = strength();
  request.mockResolvedValue([first.id]);
  render(<WorkoutTrackerPage />);
  await selectPhoto();
  expect(exerciseSelect()).toHaveValue(first.id);
  expect(screen.getByRole("status")).toHaveTextContent(first.name);
});

it.each(operations)(
  "%s後の応答は反映せず、送信も止める",
  async (_name, operate) => {
    let resolve!: (ids: string[]) => void;
    request.mockReturnValue(new Promise((res) => (resolve = res)));
    render(<WorkoutTrackerPage />);
    await selectPhoto();
    expect(sentSignal().aborted).toBe(false);
    operate();
    expect(sentSignal().aborted).toBe(true);
    const value = (exerciseSelect() as HTMLSelectElement).value;
    expect(screen.queryByText(texts.photo.busy)).not.toBeInTheDocument();
    await act(async () => resolve([strength()[0].id]));
    expect(exerciseSelect()).toHaveValue(value);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  },
);

it("記録を追加した後の応答は反映せず、送信も止める", async () => {
  let resolve!: (ids: string[]) => void;
  request.mockReturnValue(new Promise((res) => (resolve = res)));
  render(<WorkoutTrackerPage />);
  fireEvent.change(exerciseSelect(), { target: { value: strength()[1].id } });
  await selectPhoto();
  addRecord();
  expect(sentSignal().aborted).toBe(true);
  expect(exerciseSelect()).toHaveValue("");
  await act(async () => resolve([strength()[0].id]));
  expect(exerciseSelect()).toHaveValue("");
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it.each([
  ...operations,
  [
    "記録を追加した",
    () => {
      fireEvent.click(screen.getByRole("button", { name: strength()[1].name }));
      addRecord();
    },
  ] as [string, () => void],
])("%sら表示中の候補を消す", async (_name, operate) => {
  const [first, second] = strength();
  request.mockResolvedValue([first.id, second.id]);
  render(<WorkoutTrackerPage />);
  await selectPhoto();
  expect(screen.getByRole("button", { name: first.name })).toBeInTheDocument();
  operate();
  expect(
    screen.queryByRole("button", { name: first.name }),
  ).not.toBeInTheDocument();
});
