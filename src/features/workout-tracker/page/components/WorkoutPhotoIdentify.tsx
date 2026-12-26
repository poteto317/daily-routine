"use client";

import { useId, useRef, type ChangeEvent } from "react";
import type { WorkoutExercise } from "@/types/routine";
import texts from "../../locales/ja.json";
import type { WorkoutPhotoError } from "../../photo/toWorkoutPhotoError";
import { useWorkoutPhotoIdentification } from "../../photo/useWorkoutPhotoIdentification";
import { WorkoutPhotoCancelButton } from "./WorkoutPhotoCancelButton";

const errorMessages: Record<WorkoutPhotoError, string> = {
  limit: texts.photo.errorLimit,
  unavailable: texts.photo.errorUnavailable,
  unreadable: texts.photo.errorUnreadable,
  appCheck: texts.photo.errorAppCheck,
  failed: texts.photo.errorFailed,
};

const pickerClassName =
  "flex-1 py-2 rounded-lg text-sm font-medium text-center bg-gray-100 dark:bg-gray-300 text-gray-700 cursor-pointer hover:bg-gray-200 focus-within:ring-2 focus-within:ring-blue-500 has-disabled:opacity-50 has-disabled:cursor-not-allowed";

type WorkoutPhotoIdentifyProps = {
  /** 候補にする種目（現在のラベルのもの） */
  exercises: WorkoutExercise[];
  onSelectAction: (exerciseId: string) => void;
};

/**
 * 写真を撮る・選ぶと種目を判定する欄。Firebase が未設定の環境では何も出さない。
 */
export const WorkoutPhotoIdentify = ({
  exercises,
  onSelectAction,
}: WorkoutPhotoIdentifyProps) => {
  const titleId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const {
    status,
    view,
    selected,
    candidates,
    isEmpty,
    identify,
    cancel,
    selectExercise,
  } = useWorkoutPhotoIdentification(exercises, onSelectAction);
  if (status === "unavailable") return null;

  const disabled =
    status !== "signed-in" || exercises.length === 0 || view.type === "busy";
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 同じ写真を選び直しても change が起きるようにする
    event.target.value = "";
    if (file) void identify(file);
  };

  const renderPicker = (text: string, capture?: "environment") => (
    <label className={pickerClassName}>
      {text}
      <input
        type="file"
        accept="image/*"
        capture={capture}
        disabled={disabled}
        onChange={handleChange}
        className="sr-only"
      />
    </label>
  );

  return (
    <div
      ref={groupRef}
      role="group"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="space-y-2"
    >
      <p id={titleId} className="text-xs text-gray-500 dark:text-gray-600">
        {texts.photo.title}
      </p>
      <div className="flex gap-2">
        {renderPicker(texts.photo.takePhoto, "environment")}
        {renderPicker(texts.photo.chooseImage)}
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-600">
        {texts.photo.note}
      </p>
      {status === "signed-out" && (
        <p className="text-sm text-gray-600 dark:text-gray-600">
          {texts.photo.signedOut}
        </p>
      )}
      {/* 判定が終わった瞬間に「中止」を押しても下の候補に当たらないよう、高さを保つ */}
      <div className="flex min-h-9 items-center justify-between gap-2">
        <div role="status" className="text-sm text-gray-700">
          {view.type === "busy" && texts.photo.busy}
          {view.type === "cancelled" && texts.photo.cancelled}
          {selected &&
            texts.photo.selectedTemplate.replace("{name}", () => selected.name)}
          {candidates.length > 0 && texts.photo.candidates}
          {isEmpty && texts.photo.empty}
        </div>
        {view.type === "busy" && (
          <WorkoutPhotoCancelButton
            onCancelAction={cancel}
            focusFallbackRef={groupRef}
          />
        )}
      </div>
      {candidates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {candidates.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              onClick={() => selectExercise(exercise.id)}
              className="px-3 py-1 rounded-lg text-sm border border-blue-600 text-blue-700 bg-white hover:bg-blue-50"
            >
              {exercise.name}
            </button>
          ))}
        </div>
      )}
      {view.type === "error" && (
        <p className="text-sm text-red-600 dark:text-red-700" role="alert">
          {errorMessages[view.error]}
        </p>
      )}
    </div>
  );
};
