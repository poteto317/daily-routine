# 共通処理と画像処理の実装計画

[設計](../specs/2026-12-24-shared-behaviors-design.md) に沿って既存の入出力を固定し、各責務をテストと一緒にコミットする。フロントの機能名は src/features 配下を指す。

- [x] routine/components の RoutineItem と SortableRoutineItem は useRoutineItemActions で操作を共有。SortableRoutineEditModeItem と SortableRoutineNormalDragItem は SortableRoutineCard で共通描画し、ハンドルのイベント、透明度、通常タップ、スワイプを既存テストで確認。
- [x] settings/state の settingsFormStateResult と settingsPageStateSnapshot から保存入力型を共有。useSettingsPersistence と Effect の初回抑止を維持。helpers のスイッチと AppearanceSection の選択肢をそれぞれ共通化し変更先を検証。
- [x] statistics/page/statisticsPeriodActions の移動方向を -1 と 1 にまとめ、年越しと入力不変を追加検証（L-7619 暦）。test-matrix/testMatrixDataMutations は一覧と詳細でそれぞれ更新関数を渡し、未選択・不一致の参照と値を確認。
- [x] meal の storageQueries と utils/mealFormat は日時比較を共有。src/lib/formatTimer を作り storage/core-modules/formatters と pomodoroDisplay から公開。分が3桁の表示と非破壊ソートを確認。
- [x] todo-lists の TodoListCreateForm と TodoCategoryCreateForm は TodoCreateForm の名前欄とボタンを共用。カテゴリの空表示は src/components/CategoryEmptyState を共有。IME と空欄、Escape、色、文言を検証。
- [x] workout-tracker/photo/useWorkoutPhotoIdentification の種目照合と表示用の選択結果を workoutPhotoMatches に抽出。重複、順序、削除をテストし既存の中断・世代テストを通す（L-571、L-037）。
- [x] firebase-functions/src/bugReport/resolveReportImages.ts で単一画像の判定を分離。上限、実サイズ再確認、各失敗理由と次の画像への継続、警告内容をテストする。
- [x] 対象 Jest の変更前後比較、npm run verify、Chromium E2E、find-import-cycles.mjs で確認し、レビュー後に分割コミットする。
