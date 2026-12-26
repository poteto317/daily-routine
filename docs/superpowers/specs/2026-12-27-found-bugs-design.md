# 調査で見つけた不具合の修正 設計

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/150?project=8

## 目的

リファクタリング（PR #170）の調査で見つけ、動作が変わるために残していた不具合 6 件を直す。

## 対象外

- 設定のクラウド同期の部品（`CloudSyncSection`・`useCloudSyncState`）と初回同期の自動判定（`syncLatestData`）が画面につながっていないこと。機能の要否の判断なので扱わない。
- `.github/copilot-instructions.md` の規約の変更。
- Todo のインデントのボタンとスワイプ。常時無効のままにする。
- 過去に端末の時刻帯で保存された日記の日付の付け替え。

## 1. テーマをライトに替えても背景が暗いまま残る

**原因**: `globals.css` は `prefers-color-scheme: dark` かつ `:root:not(.light)` のとき背景を暗くする。起動時の処理（`src/hooks/themeEffectActions.ts`）は `light` クラスを付けるが、設定画面の `applyTheme`（`src/features/settings/state/theme.ts`）は `dark` を付け外しするだけで、`light` を扱わない。そのため、ダークまたは自動で開いた画面でライトに替えると起きる。ライトで開いた画面では、起動時に付いた `light` が残っているので起きない。

**修正**: 起動時の処理が持つ正しい関数を `src/lib/documentTheme.ts` の `applyThemeToDocument(theme, prefersDark)` に移し、両方から使う。`prefersDark` は `() => boolean` にし、`auto`（と未知の値）のときだけ呼ぶ。

| テーマ           | 付くクラス                       |
| ---------------- | -------------------------------- |
| `light`          | `light` だけ                     |
| `dark`           | `dark` だけ                      |
| `auto`・未知の値 | OS がダークなら `dark`、他は無し |

## 2. 名前に `$&` などが含まれると文面が崩れる

**原因**: `String.prototype.replace` の第 2 引数が文字列だと、`$&`・`$'`・`` $` ``・`$$` が特別な意味を持つ。

**修正**: 利用者の入力や外部から来る文字列を差し込む箇所は、既存の書き方（`src/features/preset/presetManagerPresentation.ts` など）に合わせて第 2 引数を関数 `() => 値` にする。数値・日付・固定の文言だけを差し込む箇所と、アプリが生成する端末 ID は変えない。

対象は次の 10 か所。

- `src/features/todo-lists/todoListDetailConfirmMessages.ts`（アイテムの題名）
- `src/features/todo-lists/useTodoListManagementActionHandlers.ts`（リスト名）
- `src/features/workout-tracker/workoutRecordConfirmMessages.ts`（運動名）
- `src/features/workout-tracker/page/workoutExerciseMutationActions.ts`（運動名）
- `src/features/workout-tracker/page/components/WorkoutExerciseEditor.tsx`（運動名）
- `src/features/workout-tracker/page/components/WorkoutPhotoIdentify.tsx`（運動名）
- `src/features/preset/presetManagerPresentation.ts` の `alertPresetApplied`（プリセット名）
- `src/features/account-admin/helpers.ts`（メールアドレス）
- `src/components/trainDelayHelpers.ts` の `getDelayReasonText`（外部の遅延理由）
- `src/lib/helpers.ts` のトークン取得失敗の文面（エラーの内容）

## 3. 達成カレンダーのアイコンの文字化け

**原因**: `src/config/locales/ja.json` のカレンダーの `icon` が、最初のコミットから壊れた文字（U+FFFD）になっている。

**修正**: カレンダー画面の題名と同じ `🗓️` にする。メニューのどのアイコンにも U+FFFD が無いことをテストで固定する。

## 4. 日記の「今日」が端末の時刻帯で決まる

**原因**: `src/features/journal/utils/journalDate.ts` の `getTodayDateString` が端末のローカル日付を返す。`docs/02-development/architecture.md` の 2-5 は、記録の日付を日本時間に統一すると定めている。

**修正**: `getTodayDateString` を削除し、共通の関数を使う。

- 描画中に今日を使う `useJournalPageState` は `useJstTodayKey`（`src/hooks/useToday.ts`）。コーディング標準に従い、`src/__tests__/reactCompilerToday.contract.test.ts` の `TODAY_TARGETS` に足す。
- イベントの中や保存処理で使う箇所（`storageEntries.ts`・`useJournalPageFormState.ts`・`useJournalSaveEntryAction.ts`・`useJournalUpdateEntryAction.ts`）と Story は `getTodayString`（`@/lib/storage/core`）。`storageEntries.ts` の `getTodayJournalEntry` は描画中にも呼ばれるが、`useState` の初期値にだけ使うので、これでよい。

日本時間の端末では動作は変わらない。更新時刻の表示（`formatUpdatedAt`）は「今日」の判定ではないので変えない。

テスト環境は `TZ=Asia/Tokyo` なので、ローカル日付に戻しても気付けない。UTC で動かす `test:budget-jst-boundary` に日記の境界テストを加え、名前を `test:jst-boundary` に変える（`package.json`・`.github/workflows/ci.yml`・`docs/03-testing/README.md`・`src/features/budget/__tests__/jstTodayBoundary.test.ts` の案内文）。

## 5. Todo の「下に追加」で何も起きない

**原因**: 表示順を「未完了→完了、カテゴリ別」に固定したとき（`84b70127`）、画面の並びと保存の並びが一致しなくなるため、`useTodoListInteractionMode` が挿入フォームを開く処理を常に無効にした。メニューのボタンだけが残った。

**方針**: 挿入を安全に行える規則を決めて、機能を復活させる。ボタンは `features.md` と機能テストの一覧（todo-lists-13）に載っている機能なので、消さない。

### 挿入の規則

押したアイテムを「対象」と呼ぶ。追加したアイテムは、フォームを閉じた後の画面で対象のすぐ下に出る。

1. **対象の子孫が 1 件以上、画面に見えている場合**: 子孫は、保存の並びでの範囲（`getItemBlockEndIndex`）で決める。対象の直後に、最初の子として入れる。インデントは「対象 + 1」と「保存の並びで対象の次にあるアイテムのインデント」の深い方。次のアイテムを新しいアイテムの子にしないため。
2. **それ以外**: 対象と、その子孫の後ろに、対象と同じインデントで入れる。折りたたまれた子や、非表示の完了済みの子を、新しいアイテムの子にしないため。
3. どちらの場合もカテゴリは対象のものを引き継ぐ。同じまとまりに表示するため。背景色はリストの既定の色（今の追加と同じ）。
4. 対象が見つからない場合（フォームを開いている間に同期で消えたなど）は、通常の追加と同じ位置に入れる。

### 押せない場合

対象が完了済みで、かつ親を持たない（ブロックの先頭の）ときは、ボタンを無効にする。追加したアイテムは未完了なので未完了のまとまりに出てしまい、対象の下に置けないため。フォームを開いている間に対象がこの状態になったときは、フォームを出さない。入力の途中の内容は残し、未完了に戻すと続きから入力できる。完了済みの子アイテムは親のまとまりに残るので、押せる。

ブロックの先頭かどうかは `getBlockAnchorIndices` で判定する（並び替えと同じ基準）。

### 変更する部品

- `todoListItemInsertBelow.ts`（新規）: 上の規則 1〜3 を行う純粋な関数 `insertItemBelow` と、型 `InsertBelowTarget`（`itemId`・`asFirstChild`）、押せるかを返す `canInsertItemBelow`。
- 追加の経路（`onAddItem` から `addItemToList` まで）: 引数 `insertAfterIndex` を `insertBelow?: InsertBelowTarget` に替える。保存の並びの番号ではなく ID で渡す。
- `useTodoListInlineInsert`: `handleInlineAdd(asFirstChild)`。対象は自分が持つ ID を使う。
- `useTodoListInteractionMode`: 常に無効にする処理と、開いたフォームを閉じる副作用を外す。ドラッグ開始で閉じる動作は残す。`sortModeActive` はインデントの無効化に使うので残す。
- `TodoListSortableItems`: 子孫が見えているかと、押せるかを求めて渡す。既存の `isParent` は流用しない。完了を隠した並びでの判定なので、隠れた完了済みの親の子を、対象の子と数えることがある。
- `TodoItemActionMenuInsertButton`: `disabled` を受け取る。
- `InlineInsertForm`: 日本語変換中のキー（Enter・Escape）では、追加も終了もしない。

## 6. 古い説明

- `tools/README.md`: `verify-icons-in-sync.mjs` は、`public/icon.svg` から作り直した画像と `public/` の PNG を画素で比べる。`src/config` や `manifest.json` は見ない。実行は CI と手動で、テストの中ではない。表に `compare-login-lcp.mjs`・`verify-sw-precache.mjs`・`verify-csp-nonce.mjs` を足す。
- `e2e/README.md`: 一覧に `shopping-list.spec.ts` と `home-fonts.spec.ts`、共通の部品に `fixtures.ts`・`routineForm.ts`・`todoListForm.ts` を足す。`todo-list.spec.ts` の説明は実際の内容に合わせる。
- `docs/03-testing/test-coverage-map.md` と `test-matrix.md` の todo-lists-13・18-8、対応表の参照先の行番号を合わせる。
- `docs/02-development/architecture.md` の 2-5: 日記の「今日」も日本時間であることと、過去の記録は付け替えないため、日本時間以外の端末で書いた記録が 1 日ずれ得ることを書く。
- `docs/04-reference/features.md`: 「＋ボタン」を今の操作（項目メニューの「下に追加」）に直し、完了済みの先頭の項目では押せないことを書く。

## テスト

- 1〜5 は、直す前に失敗するテストを先に書く。4 は `TZ=UTC` で失敗を確かめる。
- 5 は、純粋な関数の単体テスト（子が見えている・折りたたみ・完了済みの子が非表示・非表示の完了済みの子の下で未完了の孫が見えている・直後の隠れた完了済みの親の子が見えている・カテゴリ・深さが飛んだ子・対象なし）と、実物の画面と保存を使うテスト（表示順で対象のすぐ下に出る）に加え、E2E を 1 件足す。

## 決めたこと

- 「下に追加」はボタンを消さずに復活させる。文書と機能テストの一覧に残っている機能で、部品とテストもそろっている。`2026-12-26-app-wide-cleanup-design.md` は、機能の要否を利用者が決めるものとして見送った。その後、利用者がこの項目を含む一覧に「直して」と依頼したので、今回の対象にする。`84b70127` が無効にした理由（表示順と保存の並びのずれ）は、ID で渡すことと上の規則で解消する。
- `replace` をまとめる共通関数は作らない。既存の書き方が 5 か所にあり、それに合わせる方が変更が小さい。
- 日記の過去の記録は付け替えない。家計簿と同じ扱い。

## 気をつける知見

L-472（表示順と保存の並びのずれ）、L-457（親子のまとまりの途中への挿入）、L-181（テストの時刻帯）、L-8458（過去の決定の確認）。PR #170 の設計書 G6 は日記の今日を端末の時刻帯のままにしたが、動作を変えないための記載であり、方針として決めたものではない。`2026-11-03-journal-edit-date-design.md` は、日本時間への統一を別の課題として残した。今回それを行う。
