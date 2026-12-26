import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { onAuthStateChanged } from "firebase/auth";
import * as firebaseLib from "@/lib/firebase";
import { WorkoutPhotoIdentify } from "../page/components/WorkoutPhotoIdentify";
import { requestWorkoutExerciseIds } from "../photo/identifyWorkoutExerciseApi";
import { preparePhoto } from "@/lib/photo/preparePhoto";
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
jest.mock("@/lib/photo/preparePhoto", () => ({
  ...jest.requireActual("@/lib/photo/preparePhoto"),
  preparePhoto: jest.fn(),
}));

const { UnreadablePhotoError } = jest.requireActual(
  "@/lib/photo/unreadablePhotoError",
);
const request = requestWorkoutExerciseIds as jest.Mock;
const prepare = preparePhoto as jest.Mock;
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
const cancelButton = () =>
  screen.queryByRole("button", { name: texts.photo.cancel });
const clickCancel = () => fireEvent.click(cancelButton()!);
const sentSignal = () => request.mock.calls[0][2] as AbortSignal;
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
  expect(request).toHaveBeenCalledWith(
    "QUJD",
    exercises,
    expect.any(AbortSignal),
  );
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

describe("中止", () => {
  it("判定中だけボタンを出す", async () => {
    const response = deferred<string[]>();
    request.mockReturnValue(response.promise);
    setup();
    expect(cancelButton()).not.toBeInTheDocument();
    await select();
    expect(cancelButton()).toBeInTheDocument();
    await act(async () => response.resolve(["1"]));
    expect(cancelButton()).not.toBeInTheDocument();
  });

  it("応答を待たずに写真を選べるようにし、中止したことを知らせて送信を止める", async () => {
    request.mockReturnValue(deferred<string[]>().promise);
    setup();
    await select();
    clickCancel();
    expect(cameraInput()).toBeEnabled();
    expect(fileInput()).toBeEnabled();
    expect(busy()).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(texts.photo.cancelled);
    expect(sentSignal().aborted).toBe(true);
  });

  it.each([
    [
      "成功",
      (old: ReturnType<typeof deferred<string[]>>) => old.resolve(["1"]),
    ],
    [
      "失敗",
      (old: ReturnType<typeof deferred<string[]>>) =>
        old.reject(new Error("x")),
    ],
  ])("後から届いた%sを反映しない", async (_name, settle) => {
    const old = deferred<string[]>();
    request.mockReturnValue(old.promise);
    setup();
    await select();
    clickCancel();
    await act(async () => settle(old));
    expect(onSelectAction).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(texts.photo.cancelled);
  });

  it("画像の処理中に中止したら送らない", async () => {
    const image = deferred<string>();
    prepare.mockReturnValue(image.promise);
    setup();
    await select();
    clickCancel();
    expect(prepare.mock.calls[0][1].aborted).toBe(true);
    await act(async () => image.resolve("QUJD"));
    expect(request).not.toHaveBeenCalled();
  });

  it("直後に送り直した要求は、前の要求が終わっても判定中のまま残り、止まらない", async () => {
    const old = deferred<string[]>();
    const next = deferred<string[]>();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    setup();
    await select();
    clickCancel();
    await select();
    await act(async () => old.reject(new Error("x")));
    expect(busy()).toBeInTheDocument();
    expect(request.mock.calls[1][2].aborted).toBe(false);
    await select();
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => next.resolve(["2"]));
    expect(onSelectAction.mock.calls).toEqual([["2"]]);
  });

  it("StrictModeでも、送信中の要求は中止するまで止まらない", async () => {
    request.mockReturnValue(deferred<string[]>().promise);
    render(<StrictMode>{element()}</StrictMode>);
    act(() => emitAuth(userA));
    await select();
    expect(sentSignal().aborted).toBe(false);
    clickCancel();
    expect(sentSignal().aborted).toBe(true);
  });
});

describe("送信を止める", () => {
  it("ログインが変わったとき", async () => {
    request.mockReturnValue(deferred<string[]>().promise);
    setup();
    await select();
    act(() => emitAuth(userB));
    expect(sentSignal().aborted).toBe(true);
  });

  it("ログインの変更が描画される前に始めた要求は止めず、前の要求だけを止める", async () => {
    request.mockReturnValueOnce(deferred<string[]>().promise);
    request.mockResolvedValueOnce(["2"]);
    setup();
    await select();
    // 判定中は入力が無効なので、描画の前に有効になった入力の change として起こす
    const input = fileInput();
    await act(async () => {
      emitAuth(userB);
      input.disabled = false;
      fireEvent.change(input, {
        target: { files: [new File(["x"], "b.jpg", { type: "image/jpeg" })] },
      });
    });
    expect(sentSignal().aborted).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    expect(onSelectAction.mock.calls).toEqual([["2"]]);
    expect(busy()).not.toBeInTheDocument();
  });

  it("画面を離れたとき", async () => {
    request.mockReturnValue(deferred<string[]>().promise);
    const view = setup();
    await select();
    view.unmount();
    expect(sentSignal().aborted).toBe(true);
  });

  it("時間切れになったとき", async () => {
    const code = "functions/deadline-exceeded";
    request.mockRejectedValue(Object.assign(new Error(code), { code }));
    setup();
    await select();
    expect(screen.getByRole("alert")).toHaveTextContent(
      texts.photo.errorFailed,
    );
    expect(sentSignal().aborted).toBe(true);
  });
});

describe("「中止」が消えるときのフォーカス", () => {
  const endings: [
    string,
    (response: ReturnType<typeof deferred<string[]>>) => void,
  ][] = [
    ["中止", () => clickCancel()],
    ["成功", (response) => response.resolve(["1"])],
    ["失敗", (response) => response.reject(new Error("x"))],
    ["ログインの変更", () => emitAuth(userB)],
  ];

  it.each(endings)("%sで、判定の欄へ移す", async (_name, end) => {
    const response = deferred<string[]>();
    request.mockReturnValue(response.promise);
    setup();
    await select();
    cancelButton()!.focus();
    await act(async () => end(response));
    expect(screen.getByRole("group")).toHaveFocus();
  });

  it("ほかの場所にあれば動かさない", async () => {
    const response = deferred<string[]>();
    request.mockReturnValue(response.promise);
    setup();
    await select();
    await act(async () => response.resolve(["1"]));
    expect(document.body).toHaveFocus();
  });
});

it("置換の特殊な文字を含む種目名も、選んだ結果の文面にそのまま入る", async () => {
  request.mockResolvedValue(["1"]);
  setup(userA, [exercise("1", "A$&B$'C")]);
  await select();
  expect(screen.getByRole("status")).toHaveTextContent("A$&B$'C");
});
