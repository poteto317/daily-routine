# 実装プラン（#112）

設計: `../specs/2026-12-23-workout-common-exercises-design.md`。各タスクはテストを先に書く。

1. `src/types/routine/workout.ts`: `WorkoutExercise` に `deleted?: boolean` を追加する。
2. `src/features/workout-tracker/defaultWorkoutExercises.ts`: 初期種目の定義と、純粋関数 `mergeDefaultWorkoutExercises(stored)`、削除・改名の結果の保存配列を作る `removeFromStoredExercises`・`upsertStoredExercise`。
3. `storageExercises.ts`: `listWorkoutExercises()`（重ねた一覧）を追加し、追加・改名・削除を「重ねた一覧で検証し、保存データへ差分を書く」に変える。`getWorkoutExercises` は保存データのまま（同期・バックアップ用）。
4. 画面側（`useWorkoutTrackerDataState`・`workoutTrackerMutationActions`）を `listWorkoutExercises` に切り替える。
5. `page/components/WorkoutExerciseSettingsSection.tsx` と `page/useWorkoutExerciseList.ts` を追加し、`SettingsPage.tsx` に配置する。story も追加する。
6. `firebase-functions/src/agentApi/operations/workout/`: `deleted` の除外と、初期種目の削除の扱い。
7. `npm test`・`lint`・`typecheck`・`build`、実ブラウザで確認する。

## 補足
- タスク 3: `storage.ts` からも `listWorkoutExercises` を export する。使わなくなる `removeWorkoutExerciseFromList` はテストと一緒に削除する。
- タスク 4: `../storage` をモックしている 4 つのテスト（DataState・PageState・Actions・MutationActions）を `listWorkoutExercises` に合わせる。`WorkoutExerciseFlow.test.tsx` は、一覧が増えるため対象の行に絞って検索する。
- タスク 6: functions の `workoutTypes.ts` にも `deleted?: boolean` を追加する。`readExercises` は全件のままにし、一覧・検索・参照・重複判定の側で除く（書き戻しで削除の印を保つ）。削除の印には `updatedAt` を付ける。API のテストを追加する。
- 受け入れ条件 7 は `src/features/sync/__tests__/workoutExercises.integration.test.ts` にテストを足す。
- タスク 7 の検証は `npm run verify`（functions の型チェックと Tailwind の検査を含む）と `npm run build`。
- タスク 3: `workoutExercises.integration.test.ts` の追加する名前は、初期種目に無い名前にする。
- タスク 5: 設定欄は「運動記録」機能が OFF なら出さない（ON・OFF をテストする）。取り込み後に一覧が更新されること、追加・改名・削除もテストする。
