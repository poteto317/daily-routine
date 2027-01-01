# 祝日のルーティンの超過判定 実装プラン

**Goal:** 祝日に、祝日用ルーティンのカードが超過の色になる。
**設計書:** `docs/superpowers/specs/2027-01-01-routine-past-color-on-holiday-design.md`

## Task 1: 失敗するテストを足す

- [x] `src/features/routine/__tests__/jstToday.test.ts` に追加する。

```ts
  it("祝日は祝日用ルーティンを経過判定の対象にし、実際の曜日のルーティンは対象にしない", () => {
    // 2027-01-01(金・元日) 07:00 JST
    const nowMs = Date.parse("2026-12-31T22:00:00Z");

    expect(isRoutinePast(routineOn(7, "06:00"), nowMs)).toBe(true);
    expect(isRoutinePast(routineOn(7, "08:00"), nowMs)).toBe(false);
    expect(isRoutinePast(routineOn(5, "06:00"), nowMs)).toBe(false);
  });

  it("平日は祝日用だけのルーティンを経過にしない", () => {
    // 2026-12-31(木) 07:00 JST
    const nowMs = Date.parse("2026-12-30T22:00:00Z");

    expect(isRoutinePast(routineOn(4, "06:00"), nowMs)).toBe(true);
    expect(isRoutinePast(routineOn(7, "06:00"), nowMs)).toBe(false);
  });
```

- [x] `npx cross-env TZ=Asia/Tokyo jest src/features/routine/__tests__/jstToday.test.ts` で 1 件目が失敗することを確かめる。

## Task 2: 判定を直す

- [x] `jstDateTime.ts` に追加し、`getJstToday` を置き換える。`src/lib/storage/core.ts` から `toJstCalendarDate` も export する。

```ts
/** 渡した瞬間の JST の暦日を表す Date（ローカルの 0 時）。曜日や祝日の判定に渡す */
export const toJstCalendarDate = (date: Date): Date => {
  const [year, month, day] = toJstDateKey(date).split("-").map(Number);

  return new Date(year, month - 1, day);
};

export const getJstToday = (): Date => toJstCalendarDate(new Date());
```

- [x] `helpersPresentation.ts` の `isRoutinePast` を直す（`toJstDay` の import は外す）。

```ts
export const isRoutinePast = (routine: Routine, nowMs: number): boolean => {
  const now = new Date(nowMs);
  return (
    shouldShowRoutineForDate(routine, toJstCalendarDate(now)) &&
    timeToMinutes(toJstTime(now)) > timeToMinutes(routine.startTime)
  );
};
```

コメントの「今日（JST）の曜日のルーティンで」は「今日（JST）に出すルーティン（祝日は祝日用）で」に直す。

- [x] `helpers.test.setup.ts` の core のモックと、`helpers.presentation.test.ts` の曜日のモックを、新しい依存（`toJstCalendarDate`）に合わせる。曜日は返す暦日で決める（2026-08-10 は月曜、2026-08-11 は祝日なので、対象外の例には 2026-08-12 水曜を使う）。
- [x] `RoutineItem.test.setup.ts` の core のモックにも `toJstCalendarDate: jest.fn(() => new Date(2026, 7, 10))`（月曜・非祝日）を足し、`toJstDay` のモックと置き換える。
- [x] ほかに `@/lib/storage/core` をモックして超過判定を通るテストが落ちたら、同じように直す。

## Task 3: 検証

- [x] `npm run verify` が通る。
