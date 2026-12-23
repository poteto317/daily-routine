# クラウド同期セットアップガイド

Firebase Firestoreを使用したクラウド同期機能のセットアップ手順です。

## Firestoreセキュリティルール

リポジトリ直下の [`firestore.rules`](../../firestore.rules) を適用します。アカウント管理者の移行を含む公開手順は [セットアップチェックリスト](SETUP_CHECKLIST.md#4-firestore-セキュリティルールの設定) を参照してください。

## Firebase Authentication設定

1. Firebaseコンソールで「Authentication」を開く
2. 「Sign-in method」タブで「匿名」を有効化する

## 実装内容

### 主な機能

1. **匿名認証**
   - ログイン画面の「匿名でログイン」から始める（自動では始まらない）
   - 各デバイスに一意のユーザーIDが割り当てられる

2. **手動同期**
   - 設定画面から手動でアップロード/ダウンロード
   - アップロード: ローカルデータをクラウドに保存
   - ダウンロード: クラウドのデータをローカルに取得

3. **リアルタイム変更検知**
   - Firestoreのリスナーで他の端末からの変更を検知
   - 変更があった場合は通知とステータス表示
   - 自分の端末からの変更は無視

4. **同期ステータス**
   - 同期中/完了/エラーの状態を表示
   - 最終同期時刻を記録
   - リモート変更の有無を表示

5. **同期履歴・スナップショット復元**
   - 直近最大5件のスナップショットを自動保存
   - メニュー「同期履歴管理」からスナップショット一覧を確認・ワンクリック復元可能

### データ構造

Firestore（`users/{userId}`）に保存されるデータ：

```typescript
{
  routines: Routine[],
  dailyProgress: DailyProgress,
  dailyHistory: Record<string, DailyHistory>,
  settings: AppSettings,
  budgetData: BudgetData,
  budgetCategories: BudgetCategory[],
  budgetIncomeItems: BudgetIncomeItem[],
  budgetExpenseItems: BudgetExpenseItem[],
  journalHistory: Record<string, JournalEntry>,
  weeklyLogHistory: Record<string, WeeklyLogEntry>,
  mealHistory: Record<string, MealRecord[]>,
  weightHistory: Record<string, WeightRecord>,
  workoutRecordHistory: Record<string, WorkoutRecord[]>,
  workoutExercises: WorkoutExercise[],
  pomodoroHistory: Record<string, number>,
  workSessionHistory: Record<string, WorkSession[]>,
  workTemplates: WorkTemplate[],
  presets: RoutinePreset[],
  todoLists: TodoList[],
  todoCategories: TodoCategory[],
  lastModified: number,
  deviceId: string,
  updatedAt: Timestamp
}
```

### 使い方

#### 初めての端末でデータをアップロード

1. ルーティンを登録
2. 設定画面を開く
3. 「クラウドにアップロード」ボタンをクリック

#### 別の端末でデータをダウンロード

1. アプリを開く
2. 設定画面を開く
3. 「クラウドからダウンロード」ボタンをクリック
4. ページが自動的にリロードされ、データが反映される

#### 既存の端末で変更を同期

1. データを変更した端末で「クラウドにアップロード」
2. 他の端末で変更通知が表示される
3. 「クラウドからダウンロード」で最新データを取得

### 注意事項

- 同期は手動で行う必要があります（自動同期はありません）
- アップロード時はクラウドデータが更新され、直前までのデータは `syncSnapshots` に最大5件自動バックアップされます
- ダウンロード時は全上書きではなく、クラウドに存在しないフィールドの手元のデータは保持され、当日のチェック進捗（`dailyProgress`）も誤消失しないよう保護マージされます
- 匿名認証のため、アプリのキャッシュをクリアするとユーザーIDが変わります
- バックアップとして定期的に設定画面のエクスポート機能も併用することをおすすめします

### トラブルシューティング

#### 「リモートデータが見つかりません」エラー

- まだクラウドにデータがアップロードされていません
- まず「クラウドにアップロード」を実行してください

#### 同期中のままになる

- 30 秒で時間切れになり、解除されます。解除されない場合は、ページをリロードしてください
- ネットワーク接続を確認してください
- Firebase Consoleでプロジェクトの状態を確認してください

#### 通知が表示されない

- ブラウザの通知権限を確認してください
- 設定画面の通知テストを実行してください
- Firebaseの設定（API Key等）を確認してください

---

## 📖 関連ドキュメント

- [システムアーキテクチャ設計](../02-development/architecture.md) - 同期モデルとデータ保護設計
- [セットアップチェックリスト](./SETUP_CHECKLIST.md) - 環境構築手順
- [機能リファレンス](../04-reference/features.md) - クラウド同期機能の詳細

---

[📖 ドキュメントトップに戻る](../)
