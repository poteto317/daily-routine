# アップロードを 1 回の書き込みで終え、履歴の整理を後で行う 実装プラン（#122）

設計: `docs/superpowers/specs/2026-12-23-sync-upload-single-batch-design.md`

テストを先に書いて失敗を確認してから実装する。Task 1〜3 は互いに型でつながるので 1 つの単位で進め、型チェックと全テストは Task 3 の後に通す。

## Task 1: 書き込み（`src/features/sync/sync/snapshotStore.ts`）

1. `createSnapshot` を `saveUploadWithSnapshot(userId, data)` に置き換える。1 つのバッチに次の 3 文書を入れる。各文書のフィールドは変えない。作った履歴の ID を返す
   - `users/{uid}`: 同期データと `updatedAt`
   - `users/{uid}/syncSnapshots/{id}`: `id`、`uploadedAt`、`deviceId`、`data`、`updatedAt`
   - `users/{uid}/syncSnapshots/{id}/payload/main`: `data`
2. 履歴の削除時に使う `saveLatestSyncData` は変えない

## Task 2: 履歴の整理（`src/features/sync/sync/snapshots.ts`）

1. `saveSyncSnapshot` を `pruneSyncSnapshots(userId, keepSnapshotId)` に置き換える。新しい方から 10 件までの一覧を取得し（`listSnapshotsNewestFirst` に件数の引数を足す）、`keepSnapshotId` と、それ以外の新しい 4 件を残して削除する。警告の文言は `locales/ja.json` に足す。失敗は `console.warn` に残し、呼び出し元へは伝えない
2. テスト（`__tests__/snapshots.test.ts`）: 6 件以上なら古いものを消す、5 件以下なら消さない、今回の履歴が最も古い日時でも消さない、一覧の失敗と削除の失敗のどちらも拒否しない、一部の削除に失敗しても残りは消す。既存の件数のテスト（`snapshots.edgeCases.test.ts`）は、整理の完了を待つ形に直す

## Task 3: アップロード（`src/features/sync/sync/upload.ts`）

1. `performUploadOperation` は `saveUploadWithSnapshot` だけを待つ
2. `uploadToFirestore` は、成功の状態を設定した後に `pruneSyncSnapshots` を待たずに呼ぶ。アップロードを始めたときのユーザーの ID（`prepared.userId`）を渡す。時間切れやエラーのときは呼ばない
3. テスト（`__tests__/sync.upload.test.ts`）:
   - 3 文書が 1 回の `commit` で書かれる（`setDoc` を直接は呼ばない）
   - 履歴の一覧が未決のままでも、アップロードが終わり「同期中」が消える
   - 履歴の一覧に失敗しても、成功のままになる
   - `commit` に失敗したら、失敗の状態になり、履歴の一覧を取得しない
   - 時間切れになったら、その後に `commit` が確定しても、履歴の一覧を取得しない
   - 書き込み中にユーザーが切り替わっても、アップロードしたユーザーの履歴だけを整理する
4. 既存の結合テスト（`snapshotRoundTrip.integration.test.ts`）の「履歴は新しい 5 件だけ」は、整理が終わるのを待って確かめる。整理に失敗して 12 件まで増えた履歴が、次からの整理で 5 件に戻ることも足す。途中の件数（上限が効いていること）と、画面用の一覧が全件を返すことも確かめる

## Task 4: 計測と文書

1. 変更前（main の 87690494）と変更後の実際の `uploadToFirestore` を、`firebase/firestore` だけを遅延付きの代役に替えて Node で動かし、呼び出しから完了までの時間を各 5 回測る。往復 100 ms / 上り 1 Mbps / 下り 5 Mbps と、往復 400 ms / 上り 0.5 Mbps / 下り 2 Mbps の 2 つの条件で、データは約 120 KB、既存の履歴は 5 件とする。どちらの条件でも中央値が短くなっていなければコミットしない。結果は PR の本文に、代役での計測だと分かるように書く
2. `docs/02-development/architecture.md` の同期の流れの図と同期スナップショットの表、`docs/03-testing/README.md` の結合テストの説明、`docs/04-reference/features.md` と `docs/03-testing/test-matrix.md`（25-2）の「最大 5 件」の説明を更新する

## 仕上げ

`npm run verify`、変更ファイルの prettier。
