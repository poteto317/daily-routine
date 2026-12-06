# グループに入っていないルーティンの週間目標の集計テスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** グループに入っていないルーティンの週間目標の集計（`calculateWeeklyGoalProgress`）を 5 つのケースで固定し、`weeklyGoalCompletions.ts:14-19,37`・`weeklyGoalDefinitions.ts:12`・`weeklyGoals.ts:59` の分岐を実行する。

**Architecture:** 既存の `statistics.weekly-goals.test.ts` に、部品を 1 つ足し、`historyEntry` の `groupId` の書き方を本番の snapshot に合わせ、describe を 1 つ足す。本番のコードは変えない。

**Tech Stack:** Jest 30（ts-jest、jsdom）

**設計書:** `docs/superpowers/specs/2026-12-06-weekly-goal-ungrouped-design.md`

**注意する知見:** L-170・L-175・L-180・L-616・L-1814・L-1815

> 注: このプランのコード例（Task 1・Task 2）は実装の前の形。レビューで、ケース 5 を既存の describe へ移し、it 名・部品のコメントを直した（末尾の「実装の後に変わった点」）。最終形は `src/features/statistics/__tests__/statistics.weekly-goals.test.ts` を正とする。

## ファイル

- 変更: `src/features/statistics/__tests__/statistics.weekly-goals.test.ts`
- 本番のコードは変えない。

## 日付の前提

- 2026-08-03・08-10・08-17・08-24・08-31・09-07 は月曜日。週は月曜に始まる。
- 既存の部品 `goal()` の既定の `startedAt` は 2026-08-03。
- タイトルは、片仮名（ストレッチ・ヨガ）と漢字（運動）にする。結果は `title.localeCompare(..., "ja")` で並ぶので、ストレッチ → ヨガ → 運動 の順になる（片仮名は漢字より前、ス は ヨ より前）。

## Task 1: 部品を整える

**Files:**

- Modify: `src/features/statistics/__tests__/statistics.weekly-goals.test.ts`

- [x] **Step 1: `historyEntry` の `groupId` を、あるときだけ書く形にする**

`historyEntry` の中の次の行を、

```ts
      groupId: item.groupId,
```

次のように変える（本番の `src/features/routine/storageDailyHistory.ts` と同じ書き方。キーの無いルーティンから `groupId: undefined` のキーを作らない）。

```ts
      ...(item.groupId ? { groupId: item.groupId } : {}),
```

- [x] **Step 2: グループに入っていないルーティンの部品を足す**

`const routines = [routine("exercise-mon"), routine("exercise-wed")];` の直後に足す。

```ts
/** グループに入っていないルーティン（groupId のキーを持たない） */
const ungroupedRoutine = (
  id: string,
  title: string,
  weeklyGoal: WeeklyGoal = goal(2),
): Routine => {
  const item: Routine = { ...routine(id, weeklyGoal), title };
  delete item.groupId;
  return item;
};
```

- [x] **Step 3: 既存のテストが通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/features/statistics/__tests__/statistics.weekly-goals.test.ts`
Expected: 既存の 15 件がすべて PASS（部品の変更で結果は変わらない）。

## Task 2: 5 つのケースを足す

**Files:**

- Modify: `src/features/statistics/__tests__/statistics.weekly-goals.test.ts`

- [x] **Step 1: ファイルの末尾に describe を足す**

```ts
describe("calculateWeeklyGoalProgress（グループに入っていないルーティン）", () => {
  it("グループに入っていないルーティンは自分の ID を目標にして、別の 2 日の完了で達成する", () => {
    const stretch = ungroupedRoutine("r1", "ストレッチ");
    const exercise = routine("exercise-mon");
    // 対象でない snapshot を先に置く（snapshot を ID で探さず先頭を使う誤りを結果に出すため）
    const sourceRoutines = [exercise, stretch];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [stretch, exercise],
      history: history(
        historyEntry("2026-08-17", ["r1", "exercise-mon"], { sourceRoutines }),
        historyEntry("2026-08-19", ["r1"], { sourceRoutines }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
      {
        goalId: "exercise",
        title: "運動",
        targetPerWeek: 2,
        completedCount: 1,
        remainingCount: 1,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("snapshot ではグループに入っていなかった完了も、今のルーティンのグループに数える", () => {
    const beforeGrouping = ungroupedRoutine("r1", "ストレッチ");
    const afterGrouping: Routine = { ...beforeGrouping, groupId: "g" };

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [afterGrouping],
      history: history(
        historyEntry("2026-08-17", ["r1"], {
          sourceRoutines: [beforeGrouping],
        }),
        historyEntry("2026-08-19", ["r1"], {
          sourceRoutines: [afterGrouping],
        }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "g",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
    ]);
  });

  it("削除したグループに入っていないルーティンは、過去週を snapshot の ID と定義で集計する", () => {
    const deletedStretch = ungroupedRoutine("r1", "ストレッチ");
    const deletedYoga = ungroupedRoutine("r2", "ヨガ");
    // 対象でない snapshot を先に置く（snapshot を ID で探さず先頭を使う誤りを結果に出すため）
    const sourceRoutines = [deletedYoga, deletedStretch];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-05T12:00:00+09:00"),
      today: new Date("2026-08-24T12:00:00+09:00"),
      routines: [],
      history: history(
        historyEntry("2026-08-03", ["r1"], { sourceRoutines }),
        historyEntry("2026-08-05", ["r1"], { sourceRoutines }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
      {
        goalId: "r2",
        title: "ヨガ",
        targetPerWeek: 2,
        completedCount: 0,
        remainingCount: 2,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("snapshot にも今のルーティンにも無い完了 ID は数えない", () => {
    const stretch = ungroupedRoutine("r1", "ストレッチ");

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [stretch],
      history: history(
        historyEntry("2026-08-17", ["r1", "ghost"], {
          sourceRoutines: [stretch],
        }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 1,
        remainingCount: 1,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("目標の開始週が今日の週より後なら、ストリークは 0 になる", () => {
    const stretch = ungroupedRoutine(
      "r1",
      "ストレッチ",
      goal(2, "2026-08-31T00:00:00+09:00"),
    );

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-09-07T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [stretch],
      history: {},
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 0,
        remainingCount: 2,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });
});
```

期待値のストリークの根拠:

- ケース 1・2: 目標は 08-03 の週に始まり、ストリークは今日の週（08-17）まで。08-03・08-10 は未達、08-17 の週で達成した目標は、現在 1・最長 1。未達の目標は、進行中の未達週を除いても達成が無いので 0・0。
- ケース 3: 過去週（08-03 の週）を選ぶと、ストリークは選んだ週まで。その週だけで達成なら 1・1、未達なら 0・0。
- ケース 4: 08-17 の週は 1 回だけで未達。前の週も未達なので 0・0。
- ケース 5: 目標の開始週（08-31）が、ストリークの終わり（今日の週 08-17）より後なので、達成の配列は空で 0・0。

期待値が実装と合わないときは、本番のコードを読み直して、上の根拠のどこが違うかを確かめてから期待値を直す。期待値を実行結果からそのまま写さない（L-589）。

- [x] **Step 2: 実行と、分岐のカバレッジ**

Run: `TZ=Asia/Tokyo npx jest src/features/statistics/__tests__/statistics.weekly-goals.test.ts --coverage --collectCoverageFrom='src/features/statistics/statistics/weeklyGoal*.ts' --coverageReporters=text --coverageReporters=json`
Expected: 20 件が PASS。text の表は未実行の行しか示さず、`% Branch` はファイル全体の割合なので、分岐は `coverage/coverage-final.json` で確かめる。該当ファイルの `branchMap` から、`weeklyGoalCompletions.ts` の 14・19・37 行目、`weeklyGoalDefinitions.ts` の 12 行目、`weeklyGoals.ts` の 59 行目にある分岐を探し、`b` の回数がどの側も 0 でないことを確かめる（`coverage/` は .gitignore の対象）。

- [x] **Step 3: Prettier・lint・型検査**

Run: `npx prettier --write src/features/statistics/__tests__/statistics.weekly-goals.test.ts && npx eslint --max-warnings 0 src/features/statistics/__tests__/statistics.weekly-goals.test.ts && npm run typecheck`
Expected: エラーも警告も無い。

## Task 3: 変異の確認と全体の検証

**Files:**

- 一時的に変更して元に戻す: `src/features/statistics/statistics/weeklyGoalDefinitions.ts`・`weeklyGoalCompletions.ts`・`weeklyGoals.ts`

- [x] **Step 1: 変異ごとに、狙ったテストが落ちることを確かめる**

作業ツリーで `git checkout`・`git stash` は使わない。最初に 3 つの本番のファイルを scratch の一時ディレクトリへ控える。変異ごとに次の順で進める。

1. 元の実装で、テストファイル全体が通ることを確かめる。
2. 変更を 1 つ入れ、`diff` で当たったことを確かめる。
3. テストファイル全体と、狙った it を `-t "<表の文字列>"` で単独に実行した場合の両方で FAIL することを確かめる。`-t` には表の文字列（it 名の接頭辞）をそのまま渡す。出力の `Tests:` の行で、狙った件数が failed になり、残りが skipped であること（0 件の実行ではないこと）を確かめる。
4. 失敗のメッセージで、狙った it の `expect(result).toEqual(...)` で落ちたこと（型エラーや準備の失敗ではないこと）を確かめる。
5. 控えから書き戻し、`cmp` で一致を確かめる。

| #   | 変異                                                                                                                                                                                       | `-t` に渡す文字列                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| 1   | `getGoalId` を `item.id` だけにする（`weeklyGoalDefinitions.ts:12`）                                                                                                                       | `snapshot ではグループに入っていなかった完了` |
| 2   | `getGoalId` を `item.groupId ?? ""` にする                                                                                                                                                 | `グループに入っていないルーティンは自分の ID` |
| 3   | `resolveCompletedGoalId` の 14 行目（`if (snapshot?.groupId) return snapshot.groupId;`）の直後、16 行目の `const currentRoutine = ...` の前に `if (snapshot) return snapshot.id;` を入れる | `snapshot ではグループに入っていなかった完了` |
| 4   | `resolveCompletedGoalId` の最後を `return null;` にする                                                                                                                                    | `グループに入っていない削除済みルーティン`    |
| 5   | `weeklyGoals.ts` の `: [];` を `: [true];` にする                                                                                                                                          | `目標の開始週が今日の週より後`                |
| 6   | `snapshots.find(({ id }) => id === completedRoutineId)` を `snapshots[0]` にする                                                                                                           | `グループに入っていない削除済みルーティン`    |

変異 6 は、ケース 1（`グループに入っていないルーティンは自分の ID`）でも落ちることを、`-t` を分けて確かめる。

設計書の「変異で検出できないこと」の 2 つ（37 行目の読み飛ばしを消す、59 行目の条件を常に真にする）は等価な変異なので、確かめない。

Expected: 6 つとも狙った it で FAIL。通ってしまう変異があれば、テストを直してから次へ進む。最後に `git status --short` で、本番のファイルに変更が残っていないことを確かめる。

- [x] **Step 2: 全体の検証**

Run: `npm run verify:fast`
Expected: すべて成功。

## 実装の後に変わった点

Task 2 のコード例は実装の前の形のまま残している。今の形はテストファイルを正とする。

- 単一責任の確認の第 1 周で、ケース 5（目標の開始週が今日の週より後）を、describe「グループに入っていないルーティン」から既存の describe「calculateWeeklyGoalProgress」の「将来週を選んでもストリークは今日の週までで計算する」の直後へ移した。確かめている分岐（`weeklyGoals.ts:59` のストリークの範囲）はグループの有無に依らないため。ルーティンは `routine("exercise-mon", goal(2, "2026-08-31T00:00:00+09:00"))` にし、期待値の `goalId`・`title` を `"exercise"`・`"運動"` にした。変異 5（`[true]`）で、ファイル全体と `-t` の単独実行の両方で落ちることを確かめ直した。
- このため、変異 2（`item.groupId ?? ""`）でケース 5 は落ちなくなり（狙いのケース 1 では落ちる）、変異 1（`getGoalId` を `item.id` だけにする）ではケース 5 も落ちるようになった（目標の ID が `exercise-mon` になる）。
- 単一責任の確認の第 2 周で、ケース 3 の it 名を「グループに入っていない削除済みルーティンは、…」に直した（「削除した」がどこにかかるか二通りに読めたため。既存の「削除済みルーティン」に表記をそろえた）。Task 3 の表の `-t` の文字列も合わせた。ケース 1 の「別の 2 日」は、既存の「異なる3日」に合わせて「異なる 2 日」にした。部品の JSDoc に、キー自体を持たない理由を書いた。
- PR レビュー第 1 周で、ケース 4 の ghost を `r1` と別の日（08-18）に置いた。同じ日だと、ghost を誤って `r1` に数えても日付でまとまって件数が変わらず、`resolveCompletedGoalId` の最後を `snapshots[0]?.id` に落とす変異が生き残ったため。 ghost を別の日に置いた後、この変異（最後を `return snapshot?.id ?? snapshots[0]?.id ?? null` にする）でケース 4 が落ちることを、ファイル全体と `-t "snapshot にも今のルーティンにも無い完了 ID"` の両方で確かめた。あわせて、変異 6（`snapshots[0]`）もケース 4 で落ちるようになった（ghost の日の先頭の snapshot が `r1` のため）。
