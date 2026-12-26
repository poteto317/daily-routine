# アプリ全体のリファクタリング 設計書

- 作成日: 2026-12-26
- カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/149?project=8
- プラン: [実装プラン](../plans/2026-12-26-app-wide-cleanup.md)

## 目的

挙動を変えずに、重複・責務の混在・依存方向の違反・未使用コードを減らす。直した後に全領域を調べ直し、下の基準を満たす候補が無くなるまで続ける。

## 採用の基準

次の 3 つをすべて満たすものだけを直す。

1. 画面、API の応答、保存するデータ、同期で送る内容が変わらない。
2. 次のどれかを減らす。
   - 片方だけ直すと不具合になる、同じ知識の重複
   - 変更する理由が違う処理の同居
   - 依存方向の違反（コーディング規約 2 章）
   - 本番から使われていないコードと公開
   - 共通関数があるのに手書きしている処理
3. 直した後のほうが読みやすい、または壊れにくいと、具体的に説明できる。

行数だけを理由にした分割、偶然似ているだけのコード、命名の好みは対象にしない。

## 直すこと

### A. Functions・ツール・設定

- **A1**: `claude/` と、レシート・写真判定の機能が、`bugReport/` と `agentApi/` の内部ファイルを参照している。日付（`jstTime.ts`、`dateFormats.ts` の実在判定）を `date-utils/` へ、画像の形式判定を `images/` へ、匿名の判定を `auth/` へ移す。関数の中身は変えない。移すのは、日付の純粋関数（`date-utils/jstTime.ts`、`date-utils/dateFormats.ts`）、`sniffImageMediaType` と `ImageMediaType`（`images/sniffImageMediaType.ts`）、`isAnonymousSignInProvider`（`auth/isAnonymousSignInProvider.ts`）だけ。報告専用の定数は、`revoke-report-image-links.mjs` と `rulesConsistency.test.ts` が読むので `bugReport/imageFormats.ts` に残す。
- **A2**: スナップショット本文の参照 `payload/main` を 4 か所で組み立てている。`snapshotWriter.ts` の 1 関数にまとめる。
- **A3**: `tools/__tests__/` の `node:test` で書いた `.test.mjs` 5 件のうち 3 件が、どのスクリプトからも実行されない。基準の例外だが、ツールを直して壊しても気付けず、A9 の確認にも要るので直す。`test:tools` に 5 件をまとめ、`verify:fast` から呼ぶ。README の説明も実態に合わせる。CI の手順は変えない。
- **A4**: 本番で使われず、実態ともずれている `BugReport` 型と `BugReportMeta` 型を消す。
- **A5**: 400 エラーの生成（`invalidQuery`、`invalidField`）を共通関数に揃える。
- **A6**: `replaceExpense` の月またぎを、同じファイルの `removeExpense` と `addExpense` の組み合わせにする。
- **A7**: 管理画像のフォルダの組み立てを 1 関数にする。読む側は、旧フォルダ `bugReports/` も引き続き受け付ける。画像の base64 のデコード・上限・形式判定・再エンコードの一致を、A1 で作る `images/` の 1 関数にする。上限の値、許す形式、エラーの出し方は呼び出し側に残す。
- **A8**: 使われていない再公開を消す。テストだけが使うものは、テストの import 先を定義元に直してから消す。
- **A9**: 残骸を消す（`tsconfig.dev.json`、存在しない `functions/lib/**` の除外、`tools/verify-csp-nonce.mjs` の、直前の完全一致の後にある届かない分岐、`tools/tailwind/shorthand-scan.mjs` の使われない引数と戻り値の `rootDir`）。`firebase-functions/tsconfig.json` の `rootDir` は、出力先を決めているので消さない。`next.config.ts` の、設定と逆のコメントを直す。

### B. 同期・設定・共通層

- **B1**: ローカル更新時刻のキーとイベント名、書き込みの処理が 2 か所にある。依存の無い 1 モジュールへ移す。共有する関数は、利用者別のキーと時刻を受け取り、書き込みとイベントの送出だけを行い、例外はそのまま投げる。`runStorageWrite` で包むのは今までどおり `setLocalDataUpdatedAt` だけにする（移行側は、失敗したときに移行済みの印を書かず、次回に再試行するため）。先に、この失敗時の動きをテストで固定する。
- **B2**: 設定の数値範囲が、表示用と保存用で別に書かれている。範囲の表を 1 つにする。判定の関数は統合しない（数値でない入力の扱いが違う）。
- **B3**: 使われていない config の型と JSON の項目を消す。
- **B4**: `hooks` が `layouts` の文言を参照している。`hooks` 側の文言へ移す。
- **B5**: `lib` が `hooks` の `serviceWorkerRegistration` を参照している。React を使わない処理なので `lib` へ移す。
- **B6**: Firestore の `users/{uid}` と `syncSnapshots` の参照の組み立てが 5 ファイルに散っている。1 ファイルにまとめる。`doc` と `collection` に渡す引数の形は変えない。
- **B7**: 月別履歴の保存形、読み込みの手順、消す月の決め方が重複している。それぞれ 1 関数にする。書き込みの順序と引数は変えない。対象と離れた位置にある説明コメントを移す。
- **B8**: `todoListSyncData.ts` と `workoutSyncData.ts` を、共通の `syncFieldEntry` で書く。保存の順序は変えない。
- **B9**: `isPlainObject` を `isRecord` に、`createDeviceId` の中身を `generateId("device")` に替える。`PageType` を `VALID_PAGES` から導く。
- **B10**: account-admin の使われない関数、入力の項目、文言を消す。

### C. 記録・統計系の機能

- **C1**: 「その日に出すルーティン」の規則が、履歴用と表示用の 2 か所にある。`shouldShowRoutineForDate` に揃える。
- **C2**: 日付キー（YYYY-MM-DD）の実在判定が、日記・週報・運動記録の 3 か所にある。`src/lib` の 1 か所にする。形式と実在を別々に呼べる形にする。
- **C3**: 暦月の計算（`buildDateString`、`getDaysInMonth`）が、カレンダーと統計で同じ。`src/lib` に移す。
- **C4**: ルーティンを曜日ごとに展開する処理が、単体と一括の 2 か所にある。1 関数にする。曜日が空のときの違いと、ID を作る順序は変えない。
- **C5**: 作業記録フォームの空の状態と、日記フォームの入力の反映を、それぞれ 1 か所にする。
- **C6**: 本番から使われない保存・集計・通知の関数を、専用の補助関数と再公開ごと消す。対象は次のとおり。
  - 日記: `getJournalEntriesByPeriod`、`getLatestJournalEntry`。体重: `getWeightRecordsByPeriod`、`getLatestWeightRecord`。
  - 作業記録: `updateWorkSession`、`getAllWorkSessions`、`getSessionsByWorkName`、`getWorkNameStats`、`updateWorkTemplate`、`deleteWorkTemplate`。2026-12-07 の設計書で足したテストのうち、消す関数だけのケースは一緒に消す。`deleteWorkSession`・`addWorkSession`・`getTodayWorkSessions` のケースは残す。
  - 統計: `calculatePeriodStats` と、その専用の `buildDateRange`・`buildDailyStatsForDates`。
  - ルーティンの通知: `getRoutinesNeedingNotification`、`sendBrowserNotification` と、その専用の文言。2026-12-12 の設計書は、循環の解消時の互換のために再公開を残した。通知は Service Worker に一元化され、本番の呼び出しが無いので取り下げる。`helpers.notificationMessages.identity.test.ts` と `routineHelpers.notificationMessages.test.ts` も消す。
- **C7**: 受け取り手の無い戻り値（体重の再読込、日記の `loadData`、作業記録の `resetForm`）と、そのためだけの層を消す。
- **C8**: `createWorkTrackerStartTimeRefActions`、`getStoredViewMode`、参照の無い型の公開を消す。カレンダーの引数型は、書き直している箇所で使う。
- **C9**: 小さい重複を直す（週の集計での達成率の再計算、祝日の値 `7` の直書き、復帰時の処理の重複、`runPomodoroCompletion` の別名）。
- **C10**: `@/lib/storage` の、本番で使われない再公開を消す。作業記録は、自分の機能の storage を直接参照する。`architecture.md` の説明も直す。

### D. 買い物・家計簿・Todo・食事・プリセット

- **D1**: Todo リスト管理のフォームと名前の編集を、共通フック `useNameFormState` と `useCategoryNameEditing` に替える。`useTodoListManagementFormFocus.ts` は、2026-10-30 の設計書の判断どおり残す。
- **D2**: `isDay` を `src/lib` へ移し、家計簿から買い物への依存を 1 つ減らす。
- **D3**: 食事の、受け取り手の無い `reloadMeals` と `resetForm`、使われない保存関数を消す。
- **D4**: Todo のインデントの上限を 1 つの定数にし、未設定の扱いを `getItemIndentLevel` に揃える。
- **D5**: 共通関数に替える（`pasteItemsToList`、`handleInlineAdd`、レシートの金額判定、プリセットの祝日の値と ID）。
- **D6**: 食事の種類の名前と絵文字を、辞書の 1 か所にまとめる。先に、選択肢の表示文字を固定するテストを足す。
- **D7**: 参照の無い型の公開を消す。

### E. 使われていない入口

`index.ts` 以外の、中身が再公開だけで、本番から参照が無いファイルを消す。テストは実体のファイルから import する。入口と実体に同じケースを当てているテストは、実体の側だけを残す。

- 対象は、account-admin 2 件、auth 1 件、calendar 1 件、journal 2 件、routine 1 件（`components/helpers.ts`）、settings 1 件、statistics 2 件、test-matrix 2 件、todo-lists 5 件、work-tracker 1 件、`src/hooks/headerMenuItemHelpers.ts` の 19 件と、参照を 2 か所直せば不要になる `todo-lists/pageStateActions.ts`。
- 2026-08-22 のプランは、既存の import との互換のためにこれらを残した。機能の外からの import が無くなったので消す。
- 2026-12-24 の設計書は「公開入口と実装の両方を検証する」と決めている。入口そのものを消す場合に限った例外とし、残る入口のテストは消さない。

`index.ts` は、規約で決めた機能の公開口なので残す。

## 決めたこと

- テストは、対象のコードを消すときだけ消す。import 先を直せば残せるテストは残す。
- 消す前に、テスト・Storybook・動的 import・設定・docs を含む全体で参照を調べる。消す検証と、残るテストでの対応を 1 件ずつ照合する。
- 過去の設計書とプランは当時の記録なので直さない。`docs/02-development/`、`docs/03-testing/`、`docs/04-reference/` は現状に合わせる。
- 直した後の再調査では、下の「見送ること」を候補として数えない。
- コミットは項目ごとに分ける。再調査で増えた分は、この設計書の「第 2 回」以降の節に、採否と理由を足してから直す。
- `weather`、`api-key`、`app-update`、`bug-report`、`notification`、`src/app`、`src/components`、`src/service-worker` は調査済みで、直す候補が無かった。

## 見送ること

- **機能の要否を利用者が決めるもの**
  - 設定のクラウド同期部品（`CloudSyncSection`、`useCloudSyncState` など）は画面に出ていないが、機能リファレンスに載っている。
  - Todo の「下に追加」と、インデントの操作は無効になっているが、機能リファレンスに載っている。
  - `RoutineItem` と `SectionCard` は、過去の設計書で残すと決めているか、契約テストの対象になっている。
- **直すと挙動が変わるもの**
  - 設定画面のテーマの適用が `light` クラスを付けない。
  - Todo の削除確認の文言で、題名の `$&` が置き換わる。
  - `shorthand-utils.mjs` のパスの表示、作業記録の ID の形、`isDay` と他の日付判定の年の範囲の違い。
- **理由が記録されているもの**
  - 転送の復元と同期の保存、3 つの Claude 呼び出し、`fetchWeatherData`、`*Result.ts` と `create*` の層、`src` と Functions の間の重複、Service Worker の日付の写し。
- **過去に残すと決めた公開**
  - 2026-12-12 の設計書の「残してよい TESTONLY / UNUSED」と、その後に増えた同じ種類のもの（`…ForTest(s)`、Story 用の補助、フレームワークが読む公開）。
  - 2026-12-24 の設計書で残した `getDelaySeverityColorClass` と `getDelaySeverityIcon`、2026-11-12 の設計書で残した `isRoutinePast` の公開。
- **効果が小さいもの**
  - 作業記録の、渡すだけの層（`workTrackerHookActions.ts` の 6 関数）、テストが多数使う `getMonthlyTotalExpense`、DnD の `disabled`。
- 機能どうしの `storage` の直接参照は全体に定着している。`index.ts` は画面部品も公開しており、経由に変えると読み込む範囲が広がるので変えない。

## 確かめること

- 全テスト、lint、型チェック（アプリと Functions）、`npm run test:tools`、家計簿の日付境界テスト、ビルド、CSP とプリキャッシュの検査が通る。
- 画面の確認は、画面の部品を変える D1 と D6 を中心に、既存の画面テストで行う。
- 直した後の再調査で、基準を満たす候補が 0 件になる。

## 第 2 回

第 1 回の後に全体を調べ直し、採用の基準を満たしたもの。

**共通層・Functions・tools**

- F1: `src/hooks/authSyncHandlers.ts` の使われない再公開を消す。
- F2: Functions の日記と運動記録で重複する「グループから 1 件除き、空ならキーごと消す」を、`operations/groupedItems.ts` の `removeGroupedItem` にまとめる。残りのキーの位置は保つ。空配列を残す支出は対象にしない。
- F3: `src/lib/isDay.ts` を `isDateKey` で書く。文字列以外と年 0000 を除く条件は残す。
- F4: 利用者別キーの手書きを `getUserScopedKey` に替える（`userScope.ts`、`runOncePerUser.ts`）。
- F5: 参照の無い公開を消す。`src/lib/firebase.ts` の `app`、`isWeekday`・`getDateType`・`isWeekend`、`isTimePassed`、`clearNotificationSchedules`、`requestNotificationPermission`、型 `BugReport`・`BugReportImage`・`TrainLine`。Service Worker の `CLEAR_SCHEDULES` の受け手は、更新前のタブから届き得るので残す。
- F6: 自分のファイルの中だけで使う値と型の `export` を外す。
- F7: `firebase-functions-test` を依存から外す。

**機能**

- G1: 中身が再公開だけの `weight-tracker/page/helpers.ts`、`routine/pages/helpers.ts` と、`routine/hooks/index.ts` の使われない再公開を消す。
- G2: 第 1 回で値を渡すだけになった `useMealPageActions`、`useWeightTrackerActions` と、それぞれの Result を消す。
- G3: Todo の知識を持たない並べ替えの部品を `src/hooks` と `src/lib` へ移す。
- G4: 家計簿の項目の追加・削除・保存を、同じ処理の `src/lib` の関数で書く。
- G5: 記録日の表示の書式（食事・体重・日記）を `src/lib` の 1 関数にまとめる。
- G6: 家計簿の月の日数と、日記の今日の日付の組み立てを `calendarMonth.ts` の関数で書く。日記の「今日」は端末の時刻帯のままにする。
- G7: 参照の無い文言のキーを消す。
- G8: 使われない型・関数の公開と、読まれない戻り値 `MonthStateSnapshot.monthKey` を外す。

**第 2 回で見送ること**

- `syncLatestData`（初回同期の自動判定）: 画面につながっていないが、機能の要否は利用者の判断になる。
- Todo の題名の正規化を `normalizeCategoryName` で書くこと: 名前が合わず、共通関数の改名が要る。
- 設定の範囲の数値を文言に埋め込むこと: 置き換える処理が増え、減る重複に見合わない。
- テストだけが使う公開のうち、2026-12-12 の設計書の「残してよい」に当たるもの。

## 第 3 回

第 2 回の後の再調査で、採用の基準を満たしたもの。

- H1: `useRoutines` から、本番で誰も使わない処理を消す。一括追加（`addRoutines`）、通知予定の更新（`updateNotificationSchedules` と `schedules`）、常に true の `isLoaded`。
- H2: `useRoutines` に混ざっている「自動更新間隔の設定の読み取り・変換・監視」を別のフックへ分ける。上限の 60 分は `SETTINGS_NUMBER_RANGES` から計算し、設定画面の上限と食い違わないようにする。壊れた値と負の値を既定値にする扱い、値を読む時点は変えない。
- H3: プリセットのテスト用ルーティンの同じ生成関数 2 つを 1 つにする。
- H4: 本番で誰も読まない戻り値 `latestDuration` と `totalExpenseItems` を消す。
- H5: 誰も使わない中継の公開（`STORAGE_KEY_WEIGHT`、天気の 4 件、`createLoadWeightDataAction`）を外す。
- H6: 使われないテスト補助と、ファイル内だけで使う公開を外す（テスト補助、`iconPipelineBuilders.js`、`DailyProgressState`）。
- H7: 匿名の不具合報告を拒否する書き込みから、本番で通らない「トランザクションなし」の経路を消す。`rejectAnonymousOwner` を必須にし、`claimProcessing` と同じく `onBugReportCreated.ts` から注入する。注入を落とすと型エラーになるようにする。

## 第 4 回

第 3 回までに本文を読んでいなかった範囲（カレンダー、天気、統計、プリセット、Service Worker、`src/app`、`src/layouts`、部品類など）を全部読み、採用の基準を満たしたもの。`weather` と `src/service-worker` を「候補が無かった」とした第 1 回の判定は、この回で改めた。`bug-report` と `notification` は、第 2 回の F5 で改めた。

- I1: `SortableRoutineItem` から、本番で通らない表示モードの分岐と `shouldUseSwipeOnlyRoutineItem` を消し、編集モード専用にする。
- I2: テストマトリクスの OK・NG・未確認の数え方（3 か所）を 1 つの関数にする。
- I3: 天気の「保存した場所と近い」の判定（2 か所）を 1 つにする。
- I4: `useWeeklyGoalProgress` の、本番で渡されない `now` を消す。
- I5: 月間集計の日ごとの計算を、週間集計と同じ `buildDailyStatsForDateKeys` で書く。
- I6: 本番で読まれない戻り値を消す（プリセットの複製の `failureReason`、メニューのフォーカスの `clearRestoreFocus` と `shouldRestoreFocusRef`）。
- I7: Service Worker の、送り手が無く何もしない `TEST` メッセージの分岐を消す。

## 終わりの判定

第 4 回の後の再調査で、採用の基準を満たす候補は 0 件だった。残ったのは、余っている引数や戻り値、渡すだけの小さい関数など、直しても減るものがほとんど無い軽微なものだけで、直さない。
本文は、各回の調査を合わせて `src` と Functions の本番コードの全体を読んだ（文言とテストマトリクスのデータは、参照の検索だけ）。
