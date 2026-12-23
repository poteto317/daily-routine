# 実装プラン（#113）

設計: `../specs/2026-12-23-move-exercise-management-design.md`。テストを先に直してから実装する。

1. テスト:
   - `WorkoutExerciseFlow.test.tsx`: `WorkoutExerciseSettingsSection` を描画して追加・改名・削除し、アンマウントしてから `WorkoutTrackerPage` を描画して、選択肢と履歴を確認する。選択中の種目を保存の操作で削除すると未選択になること、管理の操作が無いことと案内文も確認する。
   - `workoutExerciseMutationActions.test.ts`・`useWorkoutExerciseActions.test.tsx`: `selectedId`・`select` を除く。削除失敗は「一覧を読み直さない」で確認する。
   - `WorkoutTrackerPage.test.tsx` のモックから `exerciseActions` を除く。
2. `WorkoutTrackerPage.tsx` と `useWorkoutTrackerPageState.ts` から管理を削除する。
3. `workoutExerciseActionTypes.ts`・`workoutExerciseMutationActions.ts`・`WorkoutExerciseSettingsSection.tsx` から `selectedId`・`select` を削除する。
4. `WorkoutExerciseSelect.tsx` に案内文を出し、`locales/ja.json` の文言を変える。
5. `docs/04-reference/features.md` と `docs/03-testing/test-matrix.md`（22-3・22-5）を更新する。
6. `npm run verify` と `npm run build`。

テストは「追加→記録→改名→確認→削除→確認」の順に、設定欄と運動記録画面を交互に描画する。
