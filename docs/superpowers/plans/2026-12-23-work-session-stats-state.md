# 作業記録の統計で、履歴を読み直さない 実装プラン（#129）

設計: `docs/superpowers/specs/2026-12-23-work-session-stats-state-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。パスは `src/features/work-tracker/` の下。

## タスク 1: テンプレートごとの履歴を読む関数

- `storageSessions.ts`: `getSessionsByTemplate(): WorkSessionsByTemplate`（`ReadonlyMap<string, readonly WorkSession[]>`。`getAllWorkSessions()` の新しい順のまま分ける）を足す。古い `getSessionsByTemplateId` は、使う側を切り替えるタスク 3 の最後に消す
- `storageStats.ts`: `getTemplateStats(templateId)` の計算を、記録の配列を受け取る純粋な関数 `calculateTemplateStats(sessions)` に切り出す。`getTemplateStats` はタスク 3 の最後に消す。`getWorkNameStats` は残す
- `storage.ts`・`index.ts`・`src/lib/storage/exports/workTracker.ts` に、足した関数を公開する
- 中身だけが壊れた値（配列でない日や、`null` の記録）は、`getSessionsByTemplate` の中だけで除く。画面を開いた時点で全履歴を読むようになるので、除かないと画面が開けなくなる。`getWorkSessionHistory` は変えない（追加・削除は読んだ全体を書き戻し、同期もこの関数で読むので、ここで除くと保存データから消える）
- テスト: 新しい順、テンプレートの分け方、値が無い・JSON として壊れている・中身だけが壊れているときに例外にならない

## タスク 2: 画面の状態に持つ

- `page/useWorkTrackerSessionsState.ts`: `sessionsByTemplate` の state を足す。返す `setSessions(sessions)` は、今日の記録を入れ、`getSessionsByTemplate()` を読み直して入れる（呼ばれるのは追加・削除の保存が終わった後だけ）
- `workTrackerSessionsStateResult.ts`・`workTrackerDataStateResult.ts`・`useWorkTrackerPageState.ts`・`workTrackerPageStateResult.ts` で `sessionsByTemplate` を渡す
- `workTrackerSessionsStateResult.ts` の `setSessions` の型を `(sessions: WorkSession[]) => void` に変える
- 既存のテストを合わせる: `@/lib/storage` を差し替えている `useWorkTrackerSessionsState.test.tsx`・`useWorkTrackerDataState.test.tsx` に `getSessionsByTemplate` を足し、戻り値の形を固定した `workTrackerSessionsStateResult`・`workTrackerDataStateResult`・`workTrackerPageStateResult`・`useWorkTrackerPageState`・`useWorkTrackerDataStateComposition` のテストに `sessionsByTemplate` を足す
- テスト: `setSessions` の後に両方が新しくなる

## タスク 3: 部品が props から統計を求める

- `page/WorkTrackerPageView.tsx` → `WorkTrackerSessionForm` → `WorkTrackerTemplateInput`・`WorkTrackerTemplateInsights`、および `WorkTrackerSessionHistory` → `WorkTrackerSessionHistoryItem` に `sessionsByTemplate` を渡す
- `sessionHistoryPresentation.ts` の `getSessionHistoryMeta(session, templateSessions)` は、受け取った記録から求める。渡す先の `isSessionImprovement` の引数も `readonly WorkSession[]` にする
- 使う側をすべて切り替えた後に、`getSessionsByTemplateId`・`getTemplateStats` と公開を消す
- stories と既存のテストを合わせる
- 結合テスト（`WorkTrackerPage` を実物の保存で描画する）:
  - 作業名を入力しても、候補を選んでも、`JSON.parse` が呼ばれない
  - 記録と候補の件数を変えても、画面を開いたとき・追加・削除で履歴を読む回数が同じ
  - 入力の画面を開いたまま 1 件削除すると、選んだテンプレートの履歴・候補・ほかの行の件数が変わる
  - 過去の日が配列でない・`null` の記録を含む状態でも画面が開き、1 件追加した後も、その日の値が保存データに残る
  - 保存すると、今日の全行の件数と、次に入力の画面を開いたときの候補の件数が増える
- jest では React Compiler が動かないので、削除の後の件数は本番ビルドの Chromium でも確かめる

## タスク 4: 計測・検証・文書

- 計測: `measure-work.mjs`（新規。git 管理外）。変更前（main）と変更後のビルドを Chromium で開き、CPU を 4 倍遅くして、設計の条件 5 を交互に各 6 回測り、中央値で比べる。すべて短くなければコミットせず、設計に戻る
- 文書: `docs/` に `getTemplateStats` や作業記録の統計の説明があれば直す（無ければ変更しない）
- `npm run verify` と、変更したファイルの prettier
