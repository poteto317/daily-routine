# 起動時の users/{uid} 読み取りを 1 回にまとめる設計

- 対象カード: スクラムかんばん #64
- 作成日: 2026-12-12
- 基準: main

## 背景

起動時に次の 2 経路が同じ `users/{uid}` を全文読む。

1. ヘッダー: `useHeaderSyncStatus` → `refreshRemoteSyncStatus` → `getDoc`
2. ホーム常駐: `useFirebaseSync` → `watchRemoteChanges` → `onSnapshot`（初回スナップショットも全文）

設定側の `useCloudSyncStatusState` も `watchRemoteChanges` を張る。設定 UI から繋がると購読が 2 本になりうる。`initialSync` は export・テストのみで本番呼び出しが無い。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| SDK が同一クエリの購読をまとめるか | **頼らない。** アプリ側で単一の `onSnapshot` を共有する。 |
| 実際の転送量 | 計測なし。完了条件は読み取り／購読回数（テストで固定）。 |

## 決めたこと（推奨案を採用）

1. **共有モジュールは `src/features/sync/sync/userDocWatch.ts` に置く。**  
   - refcount 付きで `users/{uid}` の `onSnapshot` は常に最大 1 本。  
   - refcount が 0 になったら `unsubscribe` して listen を外す。  
   - `watchRemoteChanges` はこのモジュールへ委譲する（コールバック・`setSyncStatusFromComparison`・エラー時 status の振る舞いは維持）。

2. **起動時のヘッダー `getDoc` をやめる。常時マウントのヘッダーが共有購読を 1 本持つ。**  
   - `useHeaderSyncStatus` から `refreshRemoteSyncStatus()` を削除し、代わりに `watchRemoteChanges(() => {})`（共有 `userDocWatch`）を登録する。`getDoc` は呼ばない。  
   - ホーム／設定が追加で `watchRemoteChanges` しても refcount で 1 本のまま。初期ページがホーム以外でもヘッダー経由で購読が立つ。  
   - `refreshRemoteSyncStatus` の本番呼び出しはヘッダーのみだったので、**関数・export・専用テストも削除する**（手動 getDoc 経路は残さない）。

3. **購読開始は `getOrCreateUser()` 解決後に固定する。**  
   - `userDocWatch` / `watchRemoteChanges` は `getOrCreateUser()` が成功してから `onSnapshot` を張る（`currentUser` 同期チェックだけにしない）。  
   - 呼び出し直後に **必ず解除関数を返す**（Promise 待ち中でも）。その解除で、後から張った `onSnapshot` も外れる（キャンセルフラグ）。  
   - `getOrCreateUser` 失敗時は **現行どおり status を変えない**（握りつぶし。status error にはしない）。`onSnapshot` の error コールバックだけが既存どおり status error を書く。

4. **`initialSync` は削除する。**  
   - 本番 caller 無し。export・専用テストも削除。  
   - **空ローカルの自動 download はしない。** 取得は現行の手動ダウンロードのみ。

5. **非対象:** download/upload 時の意図的な `getDoc`、エージェント API、Firestore ルール変更、転送バイトの実測。

## 完了条件（カード＋設計）

- 起動パスに `refreshRemoteSyncStatus` / ヘッダー由来の `getDoc` が無い。  
- `watchRemoteChanges` を 2 回呼んでも `onSnapshot` は 1 回だけ。  
- 未ログイン相当から `getOrCreateUser` 成功後に購読が 1 本張られ、解除関数で外れる。  

## 関連知見

- 購読失敗（`onSnapshot` error）は既存どおり status へ。`getOrCreateUser` 失敗は **現行どおり握りつぶし**（status 不変）。L-001 の「成否伝達」をこの握りつぶしの根拠にはしない。
- 二重購読を画面ライフサイクルに任せない（共有 refcount）。
