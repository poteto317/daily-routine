"use client";

import { useState } from "react";
import type { WorkoutLabel } from "@/types/routine";
import texts from "../../locales/ja.json";
import { useWorkoutExerciseActions } from "../useWorkoutExerciseActions";
import { useWorkoutExerciseList } from "../useWorkoutExerciseList";
import { WorkoutExerciseManager } from "./WorkoutExerciseManager";
import { WorkoutLabelSelector } from "./WorkoutLabelSelector";

/** 設定画面で、運動の種目の選択肢を追加・改名・削除する欄。 */
export const WorkoutExerciseSettingsSection = () => {
  const [label, setLabel] = useState<WorkoutLabel>("strength");
  const { exercises, reload } = useWorkoutExerciseList();
  // 設定画面には選択中の種目が無いため、選択の操作は何もしない。
  const actions = useWorkoutExerciseActions({
    label,
    selectedId: "",
    select: () => {},
    reload,
  });

  return (
    <section>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-black mb-3">
        {texts.exercises.settingsTitle}
      </h2>
      <div className="mb-3">
        <WorkoutLabelSelector label={label} onChangeLabelAction={setLabel} />
      </div>
      <WorkoutExerciseManager
        label={label}
        exercises={exercises}
        actions={actions}
      />
    </section>
  );
};
