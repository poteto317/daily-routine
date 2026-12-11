# USER_DATA_KEYS を各機能の保存キーから組み立てる設計

- 対象カード: スクラムかんばん #66
- 作成日: 2026-12-12
- 基準: main

## 背景

`migrateToUserStorage` は手書きの `USER_DATA_KEYS`（12 件）だけを複写する。todo / budget 明細 / workout などは `getUserScopedKey` で読むのに一覧に無く、ログイン前データがログイン後に消える。キー追加を忘れても型・テストで気付けない。また `_migrated` 済みだと配列を足しても既ログイン端末では抜けキーが複写されない。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| ログイン前データを移行で守るか | **守る。** ログアウト中利用がある。既存 `migrateToUserStorage` の意図を維持し、抜けキーを足す。 |
| `daily-routines` 複写時の `_legacy-routines-copy` | **残す。** 既存の通知同期除外マーカー挙動は変更しない。 |

## 決めたこと（推奨案を採用）

1. **移行対象キーは機能側のキー定数を集約して作る。**  
   - 新規 `src/lib/storage/userDataKeys.ts`（または `core-modules/userDataKeys.ts`）が、各 feature から export されたキー定数を import し、`USER_DATA_KEYS` 配列（`as const` + 重複無し）を export する。  
   - `userScope.ts` は手書き配列をやめ、この配列を import して `migrateToUserStorage` に使う。  
   - **循環 import 回避:** feature のキー定数は storage 実装に依存しない薄いモジュールに置く。既に storage 非依存なのは `workout` / `work` の `storageKeys.ts` など。meal / journal / budget / preset / weight / routines 等で定数が `storageData.ts`（`@/lib/storage/core` 依存）に同居している場合は、先に `storageKeys.ts` へ切り出してから集約する。`userDataKeys` から `storageData` / `core` を import しない。

2. **`_migrated` 済みでも抜けキーは複写する。**  
   - `user:uid:_migrated` があっても即 return しない。各キーについて「スコープ側が空で、未スコープ側に値がある」ときだけ複写する（既存の per-key `continue` と同じ）。  
   - 全キー処理後に `_migrated` を立てる（初回も同じ経路）。  
   - 複写した直後に空配列をクラウドへ上げないこと（既存 sync の空上書き知見 L-002 / L-570）。本変更は移行配列と migrate ループの修正に留め、同期ペイロードの空判定ロジック自体は非対象。ただし完了条件で「抜けキー複写後、スコープ側に値が入っていること」を検証する。

3. **含めるキー（実ストレージキー文字列。未スコープ → `user:uid:` へ複写）。件数 21。**  
   - 既存 12:  
     `daily-routines` / `daily-progress` / `daily-history` / `app-settings` / `pomodoro-history` / `work-sessions` / `work-templates` / `budget-data` / `meal-history` / `journal-history` / `weight-history` / `routine-presets`  
   - 追加 8:  
     `todo-lists` / `todo-categories` / `budget-categories` / `budget-income-items` / `budget-expense-items` / `workout-records` / `workout-exercises` / `weekly-log-history`  
   - ローカル選択（同期ペイロード外・移行には含める）1:  
     `selected-todo-list-id`  
   - **旧設計の撤回:** `weekly-log-history` は週次ログ設計で移行対象外だったが、`getStorageItem` 経由でスコープされるため今回から含める。同じ PR で `docs/architecture.md` / ONBOARDING / 週次ログ設計のキー表・除外記述を 21 キーに合わせて直す。

4. **含めないキー。**  
   - 天気キャッシュ・地名キャッシュ（端末キャッシュ）  
   - `local-dev-auth-user` / `device-id`  
   - sync メタ: `sync-status`（非スコープ）、`synced-content-hash`（`setStorageItem` 経由でも同期ハッシュでありユーザーデータではない）、`local-data-updated-at`（同期方向の時計。未スコープの古い時刻を複写すると download が移行直後データを上書きしうる。L-659 / L-570）  
   - UI 一時状態: `currentPage` / `filterCategory` / `isEditMode` / `viewMode`  
   - test-matrix  
   - `_legacy-routines-copy` / `_migrated`（マーカー。データキーではない）

5. **テスト。**  
   - `USER_DATA_KEYS` の全文字列を期待配列と完全一致（順序も固定。件数だけにしない。L-036）。  
   - `_migrated` 済みでも未スコープの `todo-lists` がスコープへ複写される回帰を 1 本。  
   - 既存 routines 複写時の `_legacy-routines-copy` マーカーは維持されることを既存 or 追加テストで確認。

6. **非対象:** クラウド同期ペイロードのキー表変更、Firestore ルール、ログアウト時のローカル削除、空ペイロード上書き防止ロジックの改修、`selected-todo-list-id` を同期 API に載せる変更。

## 完了条件

- `USER_DATA_KEYS` が上記 21 キーと完全一致し、feature 定数から組み立てられている。  
- `_migrated` 済みでも抜けキーが複写され、スコープ側に値が入る。  
- キー追加で完全一致テストが落ちる。  
- architecture / ONBOARDING / 週次ログ設計の移行キー記述が今回の方針と矛盾しない。
