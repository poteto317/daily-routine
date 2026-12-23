import { act, renderHook } from "@testing-library/react";
import type { WorkoutRecord } from "@/types/routine";
import { useWorkoutTrackerDataState } from "../page/useWorkoutTrackerDataState";
import { getAllWorkoutRecords, listWorkoutExercises } from "../storage";

jest.mock("../storage", () => ({
  listWorkoutExercises: jest.fn(() => [
    {
      id: "ベンチプレス",
      name: "ベンチプレス",
      label: "strength" as const,
      createdAt: "",
      updatedAt: "",
    },
  ]),
  getAllWorkoutRecords: jest.fn(),
}));

const mockGetAllWorkoutRecords = getAllWorkoutRecords as jest.MockedFunction<
  typeof getAllWorkoutRecords
>;
const mockGetWorkoutExercises = listWorkoutExercises as jest.MockedFunction<
  typeof listWorkoutExercises
>;

const record: WorkoutRecord = {
  id: "1",
  date: "2026-03-01",
  label: "strength",
  exerciseName: "ベンチプレス",
  weightKg: 60,
  reps: 10,
  createdAt: "2026-03-01T00:00:00.000Z",
  updatedAt: "2026-03-01T00:00:00.000Z",
};

describe("useWorkoutTrackerDataState", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // clearAllMocks は実装を消さないため、前のテストの mockImplementation が残らないよう mockReset する。
    mockGetAllWorkoutRecords.mockReset();
  });

  it("初期表示時にgetAllWorkoutRecordsの結果をstateに反映する", () => {
    mockGetAllWorkoutRecords.mockReturnValue([record]);

    const { result } = renderHook(() => useWorkoutTrackerDataState());

    expect(result.current.records).toEqual([record]);
  });

  it("reloadで最新の記録を再取得する", () => {
    mockGetAllWorkoutRecords.mockReturnValue([]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    expect(result.current.records).toEqual([]);

    mockGetAllWorkoutRecords.mockReturnValue([record]);
    act(() => result.current.reload());

    expect(result.current.records).toEqual([record]);
  });

  it("reloadは再レンダー後も同じ関数参照を保つ（useCallbackでメモ化されている）", () => {
    mockGetAllWorkoutRecords.mockReturnValue([]);
    const { result, rerender } = renderHook(() => useWorkoutTrackerDataState());

    const firstReload = result.current.reload;
    rerender();

    expect(result.current.reload).toBe(firstReload);
  });

  it("保存内容が変わらないままreloadしてもrecordsの参照は変わらない", () => {
    mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    const first = result.current.records;

    act(() => result.current.reload());

    expect(result.current.records).toBe(first);
  });

  it("保存内容が変わらないままreloadしてもexercisesの参照は変わらない", () => {
    mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    const first = result.current.exercises;

    act(() => result.current.reload());

    expect(result.current.exercises).toBe(first);
  });

  it("保存内容が変わったらreloadで新しい内容になり参照も変わる", () => {
    mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    const first = result.current.records;

    mockGetAllWorkoutRecords.mockImplementation(() => [
      { ...record, weightKg: 70 },
    ]);
    act(() => result.current.reload());

    expect(result.current.records).not.toBe(first);
    expect(result.current.records).toEqual([{ ...record, weightKg: 70 }]);
  });

  it("種目だけ変わったらreloadでexercisesの参照が変わる", () => {
    mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    const first = result.current.exercises;

    mockGetWorkoutExercises.mockReturnValueOnce([
      {
        id: "スクワット",
        name: "スクワット",
        label: "strength" as const,
        createdAt: "",
        updatedAt: "",
      },
    ]);
    act(() => result.current.reload());

    expect(result.current.exercises).not.toBe(first);
    expect(result.current.exercises[0].name).toBe("スクワット");
  });

  it("保存イベントでも保存内容が同じならrecordsの参照は変わらない", async () => {
    const { LOCAL_DATA_UPDATED_AT_EVENT } = await import("@/lib/storage/core");
    mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }]);
    const { result } = renderHook(() => useWorkoutTrackerDataState());
    const first = result.current.records;

    act(() => window.dispatchEvent(new Event(LOCAL_DATA_UPDATED_AT_EVENT)));

    expect(result.current.records).toBe(first);
  });
});

it("購読解除後は保存イベントで再読込しない", async () => {
  const { LOCAL_DATA_UPDATED_AT_EVENT } = await import("@/lib/storage/core");
  mockGetAllWorkoutRecords.mockReturnValue([]);
  const { unmount } = renderHook(() => useWorkoutTrackerDataState());
  mockGetAllWorkoutRecords.mockClear();
  act(() => window.dispatchEvent(new Event(LOCAL_DATA_UPDATED_AT_EVENT)));
  expect(mockGetAllWorkoutRecords).toHaveBeenCalledTimes(1);
  unmount();
  act(() => window.dispatchEvent(new Event(LOCAL_DATA_UPDATED_AT_EVENT)));
  expect(mockGetAllWorkoutRecords).toHaveBeenCalledTimes(1);
});
