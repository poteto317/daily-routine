import { act, renderHook } from "@testing-library/react";
import { useRoutineCrud } from "../useRoutineCrud";
import {
  buildOps,
  restoreHistoryMocks,
  routine,
  setupHistoryMocks,
} from "./useRoutineCrud.test.setup";

describe("useRoutineCrud delete", () => {
  beforeEach(setupHistoryMocks);
  afterEach(restoreHistoryMocks);

  it("グループありなら deleteRoutineGroup を呼ぶ", () => {
    const ops = buildOps();
    const { result } = renderHook(() => useRoutineCrud(ops, true));
    act(() => result.current.deleteRoutineAction("r1"));
    expect(ops.deleteRoutineGroup).toHaveBeenCalledWith("g1");
    expect(ops.deleteRoutine).not.toHaveBeenCalled();
  });

  it("グループなしなら deleteRoutine を呼ぶ", () => {
    const ops = {
      ...buildOps(),
      routines: [{ ...routine, groupId: undefined }],
    };
    const { result } = renderHook(() => useRoutineCrud(ops, true));
    act(() => result.current.deleteRoutineAction("r1"));
    expect(ops.deleteRoutine).toHaveBeenCalledWith("r1");
    expect(ops.deleteRoutineGroup).not.toHaveBeenCalled();
  });
});
