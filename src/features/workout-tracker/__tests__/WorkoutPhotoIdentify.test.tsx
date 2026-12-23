import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { onAuthStateChanged } from "firebase/auth";
import * as firebaseLib from "@/lib/firebase";
import { WorkoutPhotoIdentify } from "../page/components/WorkoutPhotoIdentify";
import { requestWorkoutExerciseIds } from "../photo/identifyWorkoutExerciseApi";
import { prepareWorkoutPhoto } from "../photo/prepareWorkoutPhoto";
import texts from "../locales/ja.json";

jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn() }));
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
  prepareWorkoutPhoto: jest.fn(),
}));

const { UnreadablePhotoError } = jest.requireActual(
  "../photo/unreadablePhotoError",
);
const request = requestWorkoutExerciseIds as jest.Mock;
const prepare = prepareWorkoutPhoto as jest.Mock;
// import * の getter は書き換えられないので、モックの実体を書き換える
const config = jest.requireMock<{ isFirebaseConfigured: boolean }>(
  "@/lib/firebase",
);

type FakeUser = { uid: string; isAnonymous: boolean } | null;
let emitAuth: (user: FakeUser) => void;
const userA = { uid: "a", isAnonymous: false };
const userB = { uid: "b", isAnonymous: false };

const exercise = (id: string, name: string) => ({
  id,
  name,
  label: "strength" as const,
  createdAt: "",
  updatedAt: "",
});
const exercises = [exercise("1", "ベンチ"), exercise("2", "スクワット")];
const onSelectAction = jest.fn();

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const element = (list = exercises) => (
  <WorkoutPhotoIdentify exercises={list} onSelectAction={onSelectAction} />
);
const setup = (user: FakeUser = userA, list = exercises) => {
  const view = render(element(list));
  act(() => emitAuth(user));
  return view;
};
const cameraInput = () =>
  screen.getByLabelText(texts.photo.takePhoto) as HTMLInputElement;
const fileInput = () =>
  screen.getByLabelText(texts.photo.chooseImage) as HTMLInputElement;
const select = async (input = fileInput()) => {
  await act(async () => {
    fireEvent.change(input, {
      target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] },
    });
  });
};
const busy = () => screen.queryByText(texts.photo.busy);
const setMessage = (name: string) =>
  texts.photo.selectedTemplate.replace("{name}", name);

beforeEach(() => {
  jest.clearAllMocks();
  config.isFirebaseConfigured = true;
  (firebaseLib.isAppCheckReady as jest.Mock).mockReturnValue(true);
  (onAuthStateChanged as jest.Mock).mockImplementation((_auth, listener) => {
    emitAuth = listener;
    return jest.fn();
  });
  prepare.mockResolvedValue("QUJD");
  request.mockResolvedValue([]);
});

it("Firebaseが未設定なら欄を出さない", () => {
  config.isFirebaseConfigured = false;
  const { container } = render(element());
  expect(container).toBeEmptyDOMElement();
});

it("注記を表示し、片方のinputだけがカメラを指定する", () => {
  setup();
  expect(screen.getByText(texts.photo.note)).toBeInTheDocument();
  expect(cameraInput()).toHaveAttribute("capture", "environment");
  expect(fileInput()).not.toHaveAttribute("capture");
  expect(cameraInput()).toHaveAttribute("accept", "image/*");
  expect(fileInput()).toHaveAttribute("accept", "image/*");
});

it.each([
  ["撮影", cameraInput],
  ["画像の選択", fileInput],
])("%sから判定を始められる", async (_name, input) => {
  setup();
  await select(input());
  expect(request).toHaveBeenCalledWith("QUJD", exercises);
});

it.each([
  ["未ログイン", null],
  ["匿名", { uid: "x", isAnonymous: true }],
])("%sは案内を出してボタンを無効にする", (_name, user) => {
  setup(user);
  expect(screen.getByText(texts.photo.signedOut)).toBeInTheDocument();
  expect(cameraInput()).toBeDisabled();
  expect(fileInput()).toBeDisabled();
});

it("ログイン状態の確認中はボタンを無効にし、案内は出さない", () => {
  render(element());
  expect(fileInput()).toBeDisabled();
  expect(screen.queryByText(texts.photo.signedOut)).not.toBeInTheDocument();
});

it("候補の種目が無ければ無効にする", () => {
  setup(userA, []);
  expect(cameraInput()).toBeDisabled();
  expect(fileInput()).toBeDisabled();
});

it("App Checkが未準備なら専用の文言を出して送らない", async () => {
  (firebaseLib.isAppCheckReady as jest.Mock).mockReturnValue(false);
  setup();
  await select();
  expect(screen.getByRole("alert")).toHaveTextContent(
    texts.photo.errorAppCheck,
  );
  expect(prepare).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it("1件ならセットして知らせる", async () => {
  request.mockResolvedValue(["2"]);
  setup();
  await select();
  expect(onSelectAction).toHaveBeenCalledWith("2");
  expect(screen.getByRole("status")).toHaveTextContent(
    setMessage("スクワット"),
  );
});

it("複数件なら候補を出し、押すとセットする", async () => {
  request.mockResolvedValue(["2", "1"]);
  setup();
  await select();
  expect(onSelectAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "ベンチ" }));
  expect(onSelectAction).toHaveBeenCalledWith("1");
});

it("0件と一覧に無いidは判定できなかった扱いにする", async () => {
  request.mockResolvedValue(["deleted"]);
  setup();
  await select();
  expect(screen.getByRole("status")).toHaveTextContent(texts.photo.empty);
  expect(onSelectAction).not.toHaveBeenCalled();
});

it("候補の名前は現在の種目から引き、削除された候補は消す", async () => {
  request.mockResolvedValue(["1", "2"]);
  const view = setup();
  await select();
  view.rerender(element([exercise("1", "改名後")]));
  expect(screen.getByRole("button", { name: "改名後" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "スクワット" }),
  ).not.toBeInTheDocument();
  view.rerender(element([exercise("3", "別の種目")]));
  expect(screen.getByRole("status")).toHaveTextContent(texts.photo.empty);
});

it("判定中に削除された種目はセットしない", async () => {
  const response = deferred<string[]>();
  request.mockReturnValue(response.promise);
  const view = setup();
  await select();
  view.rerender(element([exercise("2", "スクワット")]));
  await act(async () => response.resolve(["1"]));
  expect(onSelectAction).not.toHaveBeenCalled();
  expect(screen.getByRole("status")).toHaveTextContent(texts.photo.empty);
});

it.each([
  ["functions/resource-exhausted", texts.photo.errorLimit],
  ["functions/unauthenticated", texts.photo.errorUnavailable],
  ["functions/permission-denied", texts.photo.errorUnavailable],
  ["functions/invalid-argument", texts.photo.errorFailed],
  ["functions/not-found", texts.photo.errorFailed],
])("失敗%sを出し分ける", async (code, message) => {
  request.mockRejectedValue(Object.assign(new Error(code), { code }));
  setup();
  await select();
  expect(screen.getByRole("alert")).toHaveTextContent(message);
});

it("画像を読み込めなければ知らせて送らない", async () => {
  prepare.mockRejectedValue(new UnreadablePhotoError());
  setup();
  await select();
  expect(screen.getByRole("alert")).toHaveTextContent(
    texts.photo.errorUnreadable,
  );
  expect(request).not.toHaveBeenCalled();
});

it("画像の処理中から判定中を表示して無効にし、2回目の選択は無視する", async () => {
  const image = deferred<string>();
  prepare.mockReturnValue(image.promise);
  setup();
  await select();
  expect(busy()).toBeInTheDocument();
  expect(cameraInput()).toBeDisabled();
  expect(fileInput()).toBeDisabled();
  await select(cameraInput());
  expect(prepare).toHaveBeenCalledTimes(1);
  await act(async () => image.resolve("QUJD"));
  expect(request).toHaveBeenCalledTimes(1);
  expect(busy()).not.toBeInTheDocument();
  expect(fileInput()).toBeEnabled();
});

it("画像の処理中にログインが変わったら送らない", async () => {
  const image = deferred<string>();
  prepare.mockReturnValue(image.promise);
  setup();
  await select();
  act(() => emitAuth(userB));
  await act(async () => image.resolve("QUJD"));
  expect(request).not.toHaveBeenCalled();
});

it("ログインがA→B→Aと変わった後の応答は反映しない", async () => {
  const response = deferred<string[]>();
  request.mockReturnValue(response.promise);
  setup();
  await select();
  act(() => emitAuth(userB));
  act(() => emitAuth(userA));
  expect(busy()).not.toBeInTheDocument();
  await act(async () => response.resolve(["1"]));
  expect(onSelectAction).not.toHaveBeenCalled();
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("ログインが変わると表示中の候補を消す", async () => {
  request.mockResolvedValue(["1", "2"]);
  setup();
  await select();
  act(() => emitAuth(userB));
  expect(
    screen.queryByRole("button", { name: "ベンチ" }),
  ).not.toBeInTheDocument();
});

it.each([
  ["完了", (old: ReturnType<typeof deferred<string[]>>) => old.resolve(["1"])],
  [
    "失敗",
    (old: ReturnType<typeof deferred<string[]>>) => old.reject(new Error("x")),
  ],
])(
  "ログイン変化の直後に再送でき、古い要求が後で%sしても判定中が残る",
  async (_name, settle) => {
    const old = deferred<string[]>();
    const next = deferred<string[]>();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    setup();
    await select();
    act(() => emitAuth(userB));
    await select();
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => settle(old));
    expect(busy()).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await select();
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => next.resolve(["2"]));
    expect(onSelectAction.mock.calls).toEqual([["2"]]);
  },
);

it("アンマウント後の応答は反映しない", async () => {
  const response = deferred<string[]>();
  request.mockReturnValue(response.promise);
  const view = setup();
  await select();
  view.unmount();
  await act(async () => response.resolve(["1"]));
  expect(onSelectAction).not.toHaveBeenCalled();
});

it("処理するたびにinputの値を空にして、同じ写真を選び直せる", async () => {
  setup();
  const input = fileInput();
  const setValue = jest.fn();
  Object.defineProperty(input, "value", { get: () => "a", set: setValue });
  await select(input);
  await select(input);
  expect(setValue.mock.calls).toEqual([[""], [""]]);
  expect(request).toHaveBeenCalledTimes(2);
});

it("StrictModeでeffectがやり直されても結果を反映する", async () => {
  request.mockResolvedValue(["2"]);
  render(<StrictMode>{element()}</StrictMode>);
  act(() => emitAuth(userA));
  await select();
  expect(onSelectAction).toHaveBeenCalledWith("2");
  expect(screen.getByText(setMessage("スクワット"))).toBeInTheDocument();
});
