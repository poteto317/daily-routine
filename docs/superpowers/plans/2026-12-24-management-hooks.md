# 管理画面と操作引数の実装計画

[設計](../specs/2026-12-24-management-hooks-design.md) に従い、TypeScript と React の既存 API を保つ。機能名は src/features 配下、共通フックは src/hooks に対応。各項目の変更と関連テストを同じコミットにまとめる。

- [x] budget の budgetIncomeItemMutations と budgetExpenseItemMutations から budgetItemMutations に配列処理を抽出。追加時だけ名前を正規化し生成関数を渡す。直接更新の金額・分類維持を確認（L-836）。
- [x] 両 ItemCrudPersistActions に共通の budgetItemPersistence を作り、確認、同一参照、名前・金額の同時保存を検証。削除対象なしの実処理テストを追加する。
- [x] useNameFormState と budget の useBudgetItemFormState を作り、カテゴリと収支の ManagementFormState で合成。閉じた後の分類と色をテストする。
- [x] usePersistedList で初期化・保存・再読込を共有。カテゴリと収支の ManagementDataState に適用し、再描画で読み直さず、再読込で保存しないことをテスト（L-466）。
- [x] 収支の作成・更新・削除の配線を共通化し、支出分類は支出側に残す。ManagementPageState から編集確定・再読込・フォーカスを共通フックへ抽出。カテゴリ画面の名称編集とフォームの返却も簡潔にする。無効入力、再読込時の終了、カテゴリ名に置換文字を含む場合を確認。
- [x] todo-lists の useTodoCategoryDragAndDrop、useTodoListDragAndDrop、useTodoListManagementDragAndDrop で ID 判定を共有。前二者は添字と操作状態も共有。ドラッグ中に配列変更・対象消失した場合を追加検証（L-775、L-1406）。
- [x] TodoCategorySortableList と TodoListManagementSortableList は行の props から型を導出し、各行へ編集操作を渡す。既存の行と一覧の描画・操作テストで確認。
- [x] meal、journal、weight-tracker/page の ActionBindings、preset の usePresetItemActions、pomodoro の pomodoroTimerActions、work-tracker/page の sessionPersistence、account-admin の accountAdminInitializationActions、hooks の headerMenuControllerResult の型を各利用側で共有。機能別にコミットし、フックの引数と戻り値を既存テストと型検査で確認。
- [x] 変更前後に npm test -- --runInBand で対象機能を確認。npm run verify と find-import-cycles.mjs で全体を検証（L-7520 正しさ）。レビュー後にコミット・PR・#134 の更新を行う。

- [x] 再調査で一致を確認した BudgetCategoryCreateForm と BudgetAllowanceItemForm の操作を BudgetNameForm に分離。BudgetExpenseList で行の型を共有し、TodoManagementRow に管理行の枠と共通ボタンを移す。IME 変換中の Enter と既存の行操作を確認する。
