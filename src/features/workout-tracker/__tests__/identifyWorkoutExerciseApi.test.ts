import { getFunctions, httpsCallable } from "firebase/functions";
import { requestWorkoutExerciseIds } from "../photo/identifyWorkoutExerciseApi";

jest.mock("firebase/functions", () => ({
  getFunctions: jest.fn(() => "functions-instance"),
  httpsCallable: jest.fn(),
}));
jest.mock("@/lib/firebase", () => ({
  getAuthInstance: jest.fn(() => ({ app: "firebase-app" })),
}));

const callable = jest.fn();
const { signal } = new AbortController();

beforeEach(() => {
  jest.clearAllMocks();
  (httpsCallable as jest.Mock).mockReturnValue(callable);
  callable.mockResolvedValue({ data: { exerciseIds: ["a"] } });
});

it("東京リージョンのcallableへ画像と種目のidと名前だけを送る", async () => {
  const exercises = [
    { id: "a", name: "ベンチ", label: "strength", createdAt: "x" },
  ];
  await expect(
    requestWorkoutExerciseIds("QUJD", exercises, signal),
  ).resolves.toEqual(["a"]);
  expect(getFunctions).toHaveBeenCalledWith("firebase-app", "asia-northeast1");
  expect(httpsCallable).toHaveBeenCalledWith(
    "functions-instance",
    "identifyWorkoutExercise",
    { timeout: 70_000, signal },
  );
  expect(callable).toHaveBeenCalledWith({
    image: "QUJD",
    exercises: [{ id: "a", name: "ベンチ" }],
  });
});

it("種目は先頭の200件まで、名前は200文字で切る", async () => {
  const exercises = Array.from({ length: 201 }, (_, i) => ({
    id: String(i),
    name: "あ".repeat(201),
  }));
  await requestWorkoutExerciseIds("QUJD", exercises, signal);
  const sent = callable.mock.calls[0][0].exercises;
  expect(sent).toHaveLength(200);
  expect(sent[199].id).toBe("199");
  expect(sent[0].name).toHaveLength(200);
});
