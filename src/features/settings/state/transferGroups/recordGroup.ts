import {
  saveJournalHistory,
  saveWeeklyLogHistory,
} from "@/features/journal/storage";
import { saveMealHistory } from "@/features/meal/storage";
import { savePomodoroHistory } from "@/features/pomodoro/storage";
import { saveWeightHistory } from "@/features/weight-tracker/storage";
import {
  saveWorkSessionHistory,
  saveWorkTemplates,
} from "@/features/work-tracker/storage";
import {
  saveWorkoutExercises,
  saveWorkoutRecordHistory,
} from "@/features/workout-tracker/storage";
import { collectTransferPayload } from "@/features/sync/sync/featureRegistry";
import { DATA_TRANSFER_ERROR_MESSAGES } from "../errorMessages";
import {
  arrayField,
  objectField,
  type TransferField,
  type TransferPayload,
} from "../transferPayloadRestore";

const invalid = DATA_TRANSFER_ERROR_MESSAGES.invalidFieldFormat;

/**
 * 日々の記録をまとめたグループ。
 *
 * ジャーナル・業務日誌・体重・運動・食事・ポモドーロ・作業記録は、どれも
 * 「日々つけた記録」として同じ扱いでよく、個別に選ぶ意味が薄いため 1 つにする。
 */
export const collectRecordTransferData = (): TransferPayload =>
  collectTransferPayload([
    "journalHistory",
    "weeklyLogHistory",
    "weightHistory",
    "workoutRecordHistory",
    "workoutExercises",
    "mealHistory",
    "pomodoroHistory",
    "workSessionHistory",
    "workTemplates",
  ]);

/** 履歴はいずれも日付などをキーにしたオブジェクト。テンプレートだけが配列 */
export const RECORD_TRANSFER_FIELDS: TransferField[] = [
  arrayField(
    "workoutExercises",
    saveWorkoutExercises,
    invalid("workoutExercises"),
  ),
  objectField("journalHistory", saveJournalHistory, invalid("journalHistory")),
  objectField(
    "weeklyLogHistory",
    saveWeeklyLogHistory,
    invalid("weeklyLogHistory"),
  ),
  objectField("weightHistory", saveWeightHistory, invalid("weightHistory")),
  objectField(
    "workoutRecordHistory",
    saveWorkoutRecordHistory,
    invalid("workoutRecordHistory"),
  ),
  objectField("mealHistory", saveMealHistory, invalid("mealHistory")),
  objectField(
    "pomodoroHistory",
    savePomodoroHistory,
    invalid("pomodoroHistory"),
  ),
  objectField(
    "workSessionHistory",
    saveWorkSessionHistory,
    invalid("workSessionHistory"),
  ),
  arrayField("workTemplates", saveWorkTemplates, invalid("workTemplates")),
];
