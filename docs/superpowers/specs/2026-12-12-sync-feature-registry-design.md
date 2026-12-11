# 同期対象機能の登録表を 1 か所にまとめる設計

- 対象カード: スクラムかんばん #68
- 作成日: 2026-12-12
- 基準: main

## 背景

同期対象は次に分散している: `collectLocalSyncData` / `saveSyncDataToLocal`（と機能別 syncData）、`USER_DATA_KEYS`（移行）、`TRANSFER_GROUP_KEYS` + `GROUP_DEFINITIONS`（データ転送）、`SyncPayload` 型、`hasAnyLocalSyncData`（settings は判定に含めない現行契約）。新機能追加で複数箇所を忘れやすい。`dateKeyMigration` の lib→features 直接 import（meal/weight）もある。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| 件数テストの有無 | **実行時のキー集合一致テストは無い。** 一方 `collectLocalSyncData` の戻り型と normalizer の `Omit<SyncPayload, …>` がコンパイル時網羅を強制する。今回は実行時のレジストリ↔`SyncPayload` キー一致テストも足す（件数だけ禁止。集合の完全一致）。 |

## 決めたこと（推奨案を採用）

1. **同期用アダプタをレジストリに集約する（転送 restore は混ぜない）。**  
   新規 `src/features/sync/sync/featureRegistry.ts`（または `syncFeatures/`）に配列/Record。エントリは少なくとも:  
   - SyncPayload 上のフィールド名（複数可）  
   - `collect()`  
   - `normalize(partial)` — 1 引数 `Partial`。ローカルは関数内 getter。settings は上書きマージ + `visibleFeatures` / `trainDelay` キーマージ  
   - `save` — フィールド別契約。`dailyProgress` は null/undefined 非保存、truthy のみ `saveDailyProgressForSync`（履歴を書かない）  
   - `storageKeys`  
   - `hasLocal(): boolean` — 現行ヘルパーを再現（settings 除外、配列長・オブジェクトキー・dailyProgress truthy、budget は expenses / categories / incomeItems / expenseItems のいずれか非空）。boolean フラグ一様化はしない  
   - 任意: 転送 **collect** 用の JSON 別名（`progress`/`history`）と progress null 非書き出し

2. **転送 restore は同期 save と共有しない。**  
   - 進捗: 転送は `saveDailyProgress`（履歴も書く）、同期は `saveDailyProgressForSync`  
   - 設定: 転送は `saveSettings` 直置き、同期は `normalizeSettings` マージ  
   - 転送は validate 後に選択グループだけ書き、空取り込みは更新時刻を進めず、`migrateDateKeys` も呼ばない  
   **collect だけ**アダプタ/レジストリを共有してよい。restore は現行の転送専用関数のまま仕様に残す。

3. **`migrateDateKeys`。**  
   全 sync save の後、`withSyncBatch` 内で **1 回だけ**。登録モジュールは `saveSyncDataToLocal` と `runDateKeyMigrationOnce` の両方が読む共通登録口（features が lib の登録 API に meal/weight コールバックを渡し、lib は features を import しない）。登録モジュールが無いと空振りする。

4. **sync 入口はレジストリだけを見る。** collect / save / normalize / hasLocal 合成はレジストリ駆動。

5. **移行キー。** `USER_DATA_KEYS` 正本。SyncPayload 対応 20 + 移行専用 `selected-todo-list-id` のみ。差集合を完全一致テスト。

6. **新機能追加で触る場所（完了条件の精确化）。**  
   レジストリ + アダプタに加え、必要なら `SyncPayload` 型、`USER_DATA_KEYS`（storageKeys）、転送グループの所属・ラベル・validate。これらを「1 か所だけ」とは言わず、チェックリストとして plan に列挙する。目標は **散在する直列挙の削除**。

7. **非対象:** SyncPayload 意味変更、Firestore ルール、LWW、UI、転送 restore の同期 save への統合。

8. **テスト。**  
   - レジストリ payload キー ≡ `keyof SyncPayload`（集合完全一致）  
   - `USER_DATA_KEYS` − レジストリ storageKeys ≡ `["selected-todo-list-id"]`  
   - settings マージ・dailyProgress 非保存・dateKey 1 回・hasLocal（settings 除外）・転送 restore 契約の回帰

## 完了条件

同期の collect/save/normalize/hasLocal がレジストリ駆動になり、直列挙が消えること。転送 collect の二重定義が減ること（restore は別契約のまま）。既存テストで結果不変。キー集合テストが完全一致であること。
