import type { RoutinePreset } from "@/types/routine";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { createPresetDeleteHandler } from "../presetDeleteActions";
import { getPresets, savePresets } from "../storage";

const makePreset = (id: string): RoutinePreset => ({
  id,
  name: id,
  routineTemplates: [
    { title: "朝食", startTime: "07:00", duration: 30, category: "life" },
  ],
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
});

describe("createPresetDeleteHandler", () => {
  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
  });

  it("削除して保存結果でstateを更新し、元に戻せる", () => {
    const presets = [makePreset("p1"), makePreset("p2")];
    savePresets(presets);
    const setPresets = jest.fn();

    createPresetDeleteHandler({ setPresets })("p1");

    expect(getPresets()).toEqual([presets[1]]);
    expect(setPresets).toHaveBeenLastCalledWith([presets[1]]);
    expect(getUndoOffer()?.message).toBe("プリセットを削除しました");

    expect(getUndoOffer()?.undo()).toBe("restored");

    expect(getPresets()).toEqual(presets);
    expect(setPresets).toHaveBeenLastCalledWith(presets);
  });
});
