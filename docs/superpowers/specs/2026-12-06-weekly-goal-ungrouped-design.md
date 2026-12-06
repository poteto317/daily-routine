# グループに入っていないルーティンの週間目標の集計テスト（設計）

- 対象カード: スクラムかんばん #36「グループに入っていないルーティンの週間目標の集計テストを追加する」
- 日付: 2026-12-06

## 背景

- 週間目標の集計（`calculateWeeklyGoalProgress`）は、目標をグループ単位で数える。目標の ID は `getGoalId`（`weeklyGoalDefinitions.ts:11-12`）で、`groupId ?? id` として決まる。グループに入っていないルーティンは、自分の `id` が目標の ID になる。
- 完了したルーティンの ID を目標の ID に変える `resolveCompletedGoalId`（`weeklyGoalCompletions.ts:8-20`）は、次の順に見る。
  1. その日の snapshot の `groupId`
  2. 今のルーティンの `getGoalId`
  3. snapshot の `id`
  4. どれも無ければ `null`（`indexCompletionDays` の 37 行目で読み飛ばす）
- 既存のテスト（`src/features/statistics/__tests__/statistics.weekly-goals.test.ts`）の部品 `routine()` は、どれも `groupId: "exercise"` を持つ。そのため、次の分岐が一度も実行されていない。
  - `weeklyGoalCompletions.ts:14-19`: snapshot に `groupId` が無いとき（14 行目の偽の側）の、今のルーティンと snapshot の `id` を見る分岐
  - `weeklyGoalCompletions.ts:37`: どこにも無い ID を読み飛ばす分岐
  - `weeklyGoalDefinitions.ts:12`: `groupId ?? id` の `id` の側
  - `weeklyGoals.ts:59`: 目標の開始週がストリークの終わりの週より後のときに、空の配列を使う分岐
- 単独のルーティンに週間目標を付けた場合の達成数や達成判定が誤っても、今のテストでは気づけない。

## 目的

カードの「足りないテストケース」5 つをテストで固定し、上に挙げた分岐を実行する。本番のコードは変えない。

## 決めたこと

1. **テストは既存の `statistics.weekly-goals.test.ts` に、describe「calculateWeeklyGoalProgress（グループに入っていないルーティン）」として足す（ケース 1〜4）。ケース 5 はグループの有無に依らないので、既存の describe「calculateWeeklyGoalProgress」に置く（3 の 5 を参照）。** 既存の部品（`goal`・`routine`・`historyEntry`・`history`）を使い、グループに入っていないルーティンを作る部品を 1 つ足す。
   - 新しい部品は、`routine()` で作った値から `groupId` のキーを取り除いたものを返す。`groupId: undefined` を入れるのではなく、キーを取り除く。実際のデータにはキーが無いため。
   - 既存の部品 `historyEntry` は、snapshot に `groupId: item.groupId` を常に書くので、キーの無いルーティンから作っても `groupId: undefined` のキーが残る。本番の snapshot の作り方（`src/features/routine/storageDailyHistory.ts` の `...(routine.groupId ? { groupId: routine.groupId } : {})`）に合わせ、`groupId` があるときだけキーを書く形に直す。既存のテストのルーティンはどれも `groupId` を持つので、既存のテストの結果は変わらない。
   - タイトルも引数で受け取る。既存の `routine()` のタイトルは「運動」で固定なので、グループのある目標と並べたときに区別できるようにする。
2. **結果は配列全体を `toEqual` で比べる。** 比べるのは `goalId`・`title`・`targetPerWeek`・`completedCount`・`remainingCount`・`isAchieved`・`currentStreak`・`longestStreak` のすべて。一部のフィールドだけを `toMatchObject` で比べると、ほかの目標が紛れ込む誤りや、別の目標へ数える誤りを見逃す（L-180）。
3. **確かめるケース**
   1. **グループに入っていないルーティンの集計**
      - 条件: グループに入っていない `r1`（週 2 回）を、同じ週の別の 2 日に完了する。あわせて、グループ「exercise」の目標（週 2 回）も置き、その週に 1 回だけ完了する。各日の snapshot には「exercise」のルーティン、`r1` の順に入れる（`historyEntry` の `sourceRoutines` で指定する。`r1` を先頭にしないのは、snapshot を ID で探さず先頭を使う誤りを結果に出すため）。
      - 期待: `r1` は `goalId: "r1"`・`completedCount: 2`・`isAchieved: true`。「exercise」は `completedCount: 1`。`r1` の完了は「exercise」に数えられず、「exercise」の完了も `r1` に数えられない。
      - 通る分岐: snapshot に `groupId` が無いので、今のルーティンの `getGoalId` の `id` の側を通る。定義も、今のルーティンから `id` の側で作られる。
   2. **snapshot の後にグループへ入れたルーティン**
      - 条件: 同じ週の月曜の snapshot は、グループに入る前の `r1`（`groupId` が無い）から作る。水曜の snapshot は、今の `r1`（`groupId: "g"`、週間目標あり）から作る。月曜と水曜に完了し、今週を表示する。
      - 期待: 月曜の完了も「g」に数えられ、結果は「g」の 1 件だけで、`completedCount: 2`。
      - 通る分岐: snapshot に `groupId` が無いので、今のルーティンの `groupId` を使う。
      - 今週を選ぶので、定義は今のルーティンからだけ作られる（現在週は snapshot の定義を混ぜない）。過去週を選ぶと、snapshot の目標「r1」の定義も並ぶ。その動きの是非はこのカードの範囲の外なので、ここでは確かめない。
   3. **削除したルーティンの過去週**
      - 条件: グループに入っていない `r1` を削除した（今のルーティンに無い）あとで、`r1` を 2 日完了した過去の週を表示する。その 2 日の snapshot には、完了していない別の削除済みルーティン `r2`（今のルーティンに無い）を先に、`r1` を後に入れる（`sourceRoutines` で指定する。snapshot が無いと、目標の定義も完了の集計もできない。`r2` を先に置くのは、snapshot を ID で探さず先頭を使う誤りで `r1` の完了が `r2` に数えられるようにするため）。期待値には `r2` の目標（完了 0 件）も入る。
      - 期待: `goalId: "r1"`・`completedCount: 2` で集計される。タイトルと目標は snapshot のものになる。
      - 通る分岐: snapshot の `id` の側（`weeklyGoalCompletions.ts:19`）と、snapshot から作る定義の `id` の側。
   4. **どこにも無い ID**
      - 条件: `r1` を 08-17 に完了する。別の日（08-18）の `completedRoutineIds` に、snapshot にも今のルーティンにも無い ID（例: `"ghost"`）だけを置く。その日の snapshot には `r1` を入れる。ghost を `r1` と別の日に置くのは、ghost を誤って `r1` に数えたときに、同じ日の完了としてまとまって件数が変わらない、ということを避けるため。
      - 期待: 例外を出さない。結果は、その ID が無い場合と同じになる（`r1` の完了 1 回だけを数える）。
   5. **開始週がストリークの終わりより後の目標**
      - 条件: グループのある既存の部品 `routine("exercise-mon", …)` を使う。今日より後の週を選ぶ。目標の `startedAt` は、今日の週より後で、かつ選んだ週以前にする。この分岐（ストリークの範囲）はグループの有無に依らないので、テストは既存の describe「calculateWeeklyGoalProgress」の「将来週を選んでもストリークは今日の週までで計算する」の直後に置く。
      - 期待: 例外を出さず、結果は「exercise」の 1 件だけで、`goalId: "exercise"`・`title: "運動"`・`targetPerWeek: 2`・`completedCount: 0`・`remainingCount: 2`・`isAchieved: false`・`currentStreak: 0`・`longestStreak: 0` のすべてを `toEqual` で確かめる。
4. **固定データは、取り違えが結果に出る値にする。**
   - `r1` と「exercise」とでは、完了の回数とタイトルを変える（L-180）。
   - ケース 2 では、月曜の完了を数えなければ 1、数えれば 2 になるようにする（片方だけの完了では区別できない）。

## 範囲に含めないこと

- 本番のコードの変更。
- 過去週で、snapshot の目標（グループに入る前の `r1`）と今の目標（`g`）が両方並ぶ動き。再現の条件は、グループに入る前の snapshot と入った後の snapshot が同じ週にあり、その過去週を選ぶこと。今の結果は、snapshot からできた目標「r1」が完了 0 件で「g」と並ぶ（月曜の完了は今のルーティン経由で「g」に数えられるため）。起こりうる不具合なので、別のカードとして起票する（本文を用意し、起票はフローの最後の報告でユーザーに引き継ぐ）。
- `groupId` が空文字のルーティンの週間目標の扱い（目標の ID が `""` になり、今の実装では完了が 0 件になる）。本番の snapshot は `...(routine.groupId ? …)` で空文字を書かず、グループの移行（`routineGroupMultiDayMigration.ts` の `routine.groupId || routine.id`）も空文字を ID に置き換えるので、本番のデータには現れにくい。そのため起票しない。
- 関係するカード「週間目標の更新が、グループに入っていない他のルーティンへ広がらない…」の内容（更新の処理で、このカードの集計とは別）。

## 変異で検出できないこと

次の 2 つは、変異を入れても結果が変わらない（等価な変異）。テストで分岐は実行するが、変異では確かめない。

- `weeklyGoalCompletions.ts:37` の `if (!goalId) return;` を消す変異。このカードのデータ（目標の ID が `null` になる場合）では、`null` を目標の ID としてマップに入れても、`null` の目標の定義は無いので、結果は変わらない。ただし `groupId: ""` のルーティンでは目標の ID が `""` になり、この行を消すと完了が数えられるようになるので、一般には等価ではない。
- `weeklyGoals.ts:59` の条件を常に真にする変異。`buildWeekStartKeys` は、開始の週が終わりの週より後なら空の配列を返すので、結果は変わらない。

## 注意する知見

- L-180: 一部のフィールドだけを比べると、取り違えを見逃す。結果は配列全体を `toEqual` で比べる。
- L-170: 候補が 1 つだけのデータでは、選ぶ処理の誤りが結果に出ない。ケース 1 では、グループのある目標と並べる。
- L-616: データの偶然の性質で誤りが隠れる。回数とタイトルを目標ごとに変える。
- L-1814: キーが無いことを `undefined` で代用しない。部品は `groupId` のキーを取り除く。

## テスト

- `TZ=Asia/Tokyo npx jest src/features/statistics/__tests__/statistics.weekly-goals.test.ts --coverage --collectCoverageFrom='src/features/statistics/statistics/weeklyGoal*.ts'` で通ること、背景に挙げた行と分岐が実行されることを確かめる。
- 変異の確認: 本番のファイルを scratch に控え、次の変更を 1 つずつ入れる。変異ごとに次のことを確かめ、最後に控えから書き戻して、`cmp` で一致を確かめる（L-175、L-1815）。
  - 入れる前に、元の実装で通ること。
  - 差分で、変更が当たったこと。
  - ファイル全体と `-t` の単独実行の両方で、狙ったケースが落ちること。
  - `Tests:` の行で、落ちた件数と skipped の件数。
  - 変異と、それぞれで落ちるケース（`-t` で単独に走らせるのは、太字のケース）:
    - `getGoalId` を常に `item.id` にする → **ケース 2**、ケース 1・5、既存のテストの大半
    - `getGoalId` を `item.groupId ?? ""` にする → **ケース 1**、ケース 3・4（目標の ID が `""` になり、37 行目で読み飛ばされる）
    - `resolveCompletedGoalId` で、今のルーティンより先に snapshot の `id` を返す → **ケース 2** だけ（ケース 1 は snapshot の `id` と `getGoalId` がどちらも `r1` で区別できない）
    - `resolveCompletedGoalId` の最後を `return null` にする → **ケース 3** だけ
    - `weeklyGoals.ts:59` の空の配列を `[true]` にする → **ケース 5** だけ（ストリークが 1 になる）
    - `resolveCompletedGoalId` の `snapshots.find(...)` を `snapshots[0]` にする → **ケース 3**、ケース 1・4（ケース 1・3 は対象でない snapshot を先に置いているので、完了が別の目標に数えられる。ケース 4 は、ghost の日の先頭の snapshot が `r1` のため）
    - `resolveCompletedGoalId` の最後を `return snapshot?.id ?? snapshots[0]?.id ?? null` にする → **ケース 4** だけ（ghost の完了が、その日の先頭の snapshot の `r1` に数えられ、`completedCount` が 2 になる）
  - ケース 2・3・4・5 は、それぞれ 1 つの変異を検出する唯一のケースで、ケース 1・3 の snapshot の並びは先頭を使う誤りを、ケース 4 で ghost を `r1` と別の日に置くのは誤って `r1` に数える誤りを検出するために決めている。そのため、条件を変えるときは、その変異で落ちることを確かめ直す。
- 全体の検証: `npm run verify:fast`。
