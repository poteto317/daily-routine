# USER_DATA_KEYS レジストリ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ログイン時移行キー `USER_DATA_KEYS` を各機能の保存キー定数から組み立て、抜けキー複写と `_migrated` 済みでの再複写を直す。

**Architecture:** feature ごとに storage 非依存の `storageKeys.ts` を用意し、`src/lib/storage/core-modules/userDataKeys.ts` がそれらを import して 21 キーの `USER_DATA_KEYS` を export する。`userScope.ts` は配列手書きをやめ、`typeof window` ガードは残し、`_migrated` 即 return だけやめてキーループでスコープ側に値があるキーは `if (existingScoped) continue`（現行どおり。空文字 `""` は複写対象）のまま抜けを埋める。

**Tech Stack:** TypeScript, Jest, Next.js localStorage helpers

**Spec:** `docs/superpowers/specs/2026-12-12-user-data-keys-registry-design.md`

## Global Constraints

- キー文字列は設計の 21 件と完全一致（下記順序固定）
- `userDataKeys` は `storageData` / `core` を import しない（循環禁止）。各 `storageKeys.ts` も `@/lib/storage` を import しない
- `_legacy-routines-copy` 挙動は維持しテストで断言する
- `local-data-updated-at` / `synced-content-hash` / `sync-status` は移行に含めない
- 同期ペイロード・Firestore ルールは非対象
- 検証コマンドは `npm run verify:fast`（最終 Task）

**21 キー（順序固定）:**

1. `daily-routines` 2. `daily-progress` 3. `daily-history` 4. `app-settings` 5. `pomodoro-history` 6. `work-sessions` 7. `work-templates` 8. `budget-data` 9. `meal-history` 10. `journal-history` 11. `weight-history` 12. `routine-presets` 13. `todo-lists` 14. `todo-categories` 15. `budget-categories` 16. `budget-income-items` 17. `budget-expense-items` 18. `workout-records` 19. `workout-exercises` 20. `weekly-log-history` 21. `selected-todo-list-id`

---

## ファイル構成

| ファイル | 責務 |
| --- | --- |
| `src/features/*/storageKeys.ts` | 実キー文字列のみ export（storage 非依存） |
| `src/lib/storage/core-modules/userDataKeys.ts` | 集約 `USER_DATA_KEYS` |
| `src/lib/storage/core-modules/userScope.ts` | migrate（配列は import。`_migrated` 即 return 削除） |
| `src/lib/storage/__tests__/userDataKeys.test.ts` | 完全一致 |
| `src/lib/storage/__tests__/core.user-storage.test.ts` | migrate 期待を更新・追加 |
| `docs/02-development/architecture.md` | 21 キー・所在 `userDataKeys.ts` |
| `docs/01-getting-started/ONBOARDING.md` | L53 / L127 |
| `docs/superpowers/specs/2026-11-07-weekly-work-log-design.md` | L54 除外文を撤回して含める |

---

### Task 1: 失敗する完全一致テスト

**Files:**
- Create: `src/lib/storage/__tests__/userDataKeys.test.ts`

- [ ] **Step 1: 期待 21 キーのテストを書く**

```ts
import { USER_DATA_KEYS } from "../core-modules/userDataKeys";

const EXPECTED = [
  "daily-routines",
  "daily-progress",
  "daily-history",
  "app-settings",
  "pomodoro-history",
  "work-sessions",
  "work-templates",
  "budget-data",
  "meal-history",
  "journal-history",
  "weight-history",
  "routine-presets",
  "todo-lists",
  "todo-categories",
  "budget-categories",
  "budget-income-items",
  "budget-expense-items",
  "workout-records",
  "workout-exercises",
  "weekly-log-history",
  "selected-todo-list-id",
] as const;

describe("USER_DATA_KEYS", () => {
  it("設計の21キーと順序・内容が完全一致", () => {
    expect([...USER_DATA_KEYS]).toEqual([...EXPECTED]);
  });
});
```

- [ ] **Step 2: 実行して失敗を確認**（モジュール未作成）

```bash
npx jest src/lib/storage/__tests__/userDataKeys.test.ts --no-coverage
```

- [ ] **Step 3: Commit** — `test: USER_DATA_KEYS 完全一致の失敗テストを追加`

---

### Task 2: feature の storageKeys 切り出し

**Files:** 下記表の Create + 各 feature の **storage キー定数定義ファイルのみ** Modify（route id や UI 文字列の `"todo-lists"` 等は置換しない）

| キー | Create | 定数を import に差し替える既存ファイル |
| --- | --- | --- |
| `daily-routines` / `daily-progress` / `daily-history` | `src/features/routine/storageKeys.ts` | `storageRoutinesCore.ts`, `storage.ts`, `storageHistoryQuery.ts` |
| `app-settings` | `src/features/settings/storageKeys.ts` | `settings/storage.ts` |
| `pomodoro-history` | `src/features/pomodoro/storageKeys.ts` | `pomodoro/storage.ts` |
| `work-sessions` / `work-templates` | （既存）`work-tracker/storageKeys.ts` | 変更不要なら触らない |
| `budget-data` / `budget-categories` / `budget-income-items` / `budget-expense-items` | `src/features/budget/storageKeys.ts` | `storageData.ts`, `storageCategories.ts`, `storageIncomeItems.ts`, `storageExpenseItems.ts` |
| `meal-history` | `src/features/meal/storageKeys.ts` | `meal/storageData.ts` |
| `journal-history` | `src/features/journal/storageKeys.ts` | `journal/storageData.ts` |
| `weekly-log-history` | `src/features/journal/weekly/storageKeys.ts` | `weeklyLogStorage.ts` |
| `weight-history` | `src/features/weight-tracker/storageKeys.ts` | `storageData.ts` は定数定義を削除し `storageKeys` を import（**re-export 向き逆転禁止**: storageKeys→storageData にしない）。`weight-tracker/storage.ts` の `STORAGE_KEY_WEIGHT` 再公開も `./storageKeys` からにする |
| `routine-presets` | `src/features/preset/storageKeys.ts` | `preset/storageData.ts` |
| `todo-lists` / `todo-categories` / `selected-todo-list-id` | `src/features/todo-lists/storageKeys.ts` | `todo-lists/storage.ts`, `storageCategories.ts` |
| `workout-records` / `workout-exercises` | （既存）`workout-tracker/storageKeys.ts` | 変更不要なら触らない |

各 `storageKeys.ts` 例:

```ts
export const STORAGE_KEY_ROUTINES = "daily-routines";
export const STORAGE_KEY_PROGRESS = "daily-progress";
export const STORAGE_KEY_HISTORY = "daily-history";
```

- [ ] **Step 1: 表どおり Create / Modify**
- [ ] **Step 2: 触った feature の既存テストが通ることを確認**
- [ ] **Step 3: Commit** — `refactor: 各機能の保存キーを storageKeys に切り出す`

---

### Task 3: userDataKeys 集約と userScope 接続

**Files:**
- Create: `src/lib/storage/core-modules/userDataKeys.ts`
- Modify: `src/lib/storage/core-modules/userScope.ts`

- [ ] **Step 1: `userDataKeys.ts` を書き切る**（プレースホルダー禁止）

```ts
import {
  STORAGE_KEY_ROUTINES,
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_HISTORY,
} from "@/features/routine/storageKeys";
import { STORAGE_KEY_SETTINGS } from "@/features/settings/storageKeys";
import { STORAGE_KEY_POMODORO } from "@/features/pomodoro/storageKeys";
import {
  STORAGE_KEY_WORK_SESSIONS,
  STORAGE_KEY_WORK_TEMPLATES,
} from "@/features/work-tracker/storageKeys";
import {
  STORAGE_KEY_BUDGET,
  STORAGE_KEY_BUDGET_CATEGORIES,
  STORAGE_KEY_BUDGET_INCOME_ITEMS,
  STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
} from "@/features/budget/storageKeys";
import { STORAGE_KEY_MEAL } from "@/features/meal/storageKeys";
import { STORAGE_KEY_JOURNAL } from "@/features/journal/storageKeys";
import { STORAGE_KEY_WEIGHT } from "@/features/weight-tracker/storageKeys";
import { STORAGE_KEY_PRESETS } from "@/features/preset/storageKeys";
import {
  STORAGE_KEY_TODO_LISTS,
  STORAGE_KEY_TODO_CATEGORIES,
  STORAGE_KEY_SELECTED_TODO_LIST_ID,
} from "@/features/todo-lists/storageKeys";
import {
  STORAGE_KEY_WORKOUT_RECORDS,
  STORAGE_KEY_WORKOUT_EXERCISES,
} from "@/features/workout-tracker/storageKeys";
import { STORAGE_KEY_WEEKLY_LOG } from "@/features/journal/weekly/storageKeys";

export const USER_DATA_KEYS = [
  STORAGE_KEY_ROUTINES,
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_HISTORY,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_POMODORO,
  STORAGE_KEY_WORK_SESSIONS,
  STORAGE_KEY_WORK_TEMPLATES,
  STORAGE_KEY_BUDGET,
  STORAGE_KEY_MEAL,
  STORAGE_KEY_JOURNAL,
  STORAGE_KEY_WEIGHT,
  STORAGE_KEY_PRESETS,
  STORAGE_KEY_TODO_LISTS,
  STORAGE_KEY_TODO_CATEGORIES,
  STORAGE_KEY_BUDGET_CATEGORIES,
  STORAGE_KEY_BUDGET_INCOME_ITEMS,
  STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
  STORAGE_KEY_WORKOUT_RECORDS,
  STORAGE_KEY_WORKOUT_EXERCISES,
  STORAGE_KEY_WEEKLY_LOG,
  STORAGE_KEY_SELECTED_TODO_LIST_ID,
] as const;
```

（定数名は各 `storageKeys.ts` の実 export 名に合わせる。値と順序は上表の 21 キーと一致させる。）

- [ ] **Step 2: `userScope.ts`** — 手書き `USER_DATA_KEYS` 配列を削除し `./userDataKeys` から import。`ROUTINES_KEY` はリテラル複製せず `STORAGE_KEY_ROUTINES` を `@/features/routine/storageKeys` から import して使う。この Task では `_migrated` 即 return はまだ触らない（Task 4）。
- [ ] **Step 3: Task 1 テスト緑**
- [ ] **Step 4: Commit** — `feat: USER_DATA_KEYS を機能キー定数から組み立てる`

---

### Task 4: `_migrated` 済みでも抜けキーを複写

**Files:**
- Modify: `src/lib/storage/core-modules/userScope.ts`
- Modify: `src/lib/storage/__tests__/core.user-storage.test.ts`

- [ ] **Step 1: 既存テストを更新し、失敗テストを追加**

既存 `migrateToUserStorageは既に移行済みなら再実行しない`（`core.user-storage.test.ts` L152）を次に置き換える:

```ts
it("migrateToUserStorageは_migrated済みでもスコープに無いキーは複写する", () => {
  localStorage.setItem("user:uid-1:_migrated", "true");
  localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
  localStorage.setItem("daily-routines", JSON.stringify([{ id: "r1" }]));

  migrateToUserStorage("uid-1");

  expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
    JSON.stringify([{ id: "1" }]),
  );
  // スコープ側がまだ無い routines も複写される（即 return 廃止）
  expect(localStorage.getItem("user:uid-1:daily-routines")).toBe(
    JSON.stringify([{ id: "r1" }]),
  );
  expect(localStorage.getItem("user:uid-1:_legacy-routines-copy")).toBe(
    "true",
  );
});

it("migrateToUserStorageはスコープ側に既にあるキーは上書きしない", () => {
  localStorage.setItem("user:uid-1:_migrated", "true");
  localStorage.setItem(
    "user:uid-1:todo-lists",
    JSON.stringify([{ id: "kept" }]),
  );
  localStorage.setItem("todo-lists", JSON.stringify([{ id: "new" }]));

  migrateToUserStorage("uid-1");

  expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
    JSON.stringify([{ id: "kept" }]),
  );
});

it("migrateToUserStorageはスコープ側が空文字なら未スコープで上書きし、未スコープ空文字は値にしない", () => {
  localStorage.setItem("user:uid-1:todo-lists", "");
  localStorage.setItem("todo-lists", JSON.stringify([{ id: "from-old" }]));
  localStorage.setItem("meal-history", "");

  migrateToUserStorage("uid-1");

  expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
    JSON.stringify([{ id: "from-old" }]),
  );
  expect(localStorage.getItem("user:uid-1:meal-history")).toBeNull();
});

it("migrateToUserStorageは複写しても local-data-updated-at を書かない", () => {
  localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));

  migrateToUserStorage("uid-1");

  expect(localStorage.getItem("local-data-updated-at")).toBeNull();
  expect(localStorage.getItem("user:uid-1:local-data-updated-at")).toBeNull();
});
```

- [ ] **Step 2: 実装** — `if (localStorage.getItem(migrationKey)) return;`（`userScope.ts` L52-53）のみ削除。`if (typeof window === "undefined") return;`（L50）は残す。キーループの `if (existingScoped) continue` と複写の `localStorage.setItem`（raw）は現行のまま — **`setStorageItem` に置き換えない**（JSON 化と `local-data-updated-at` 更新を避ける。L-476 / L-659）。ループ後に `_migrated` を立てる（既にあっても set してよい）。
- [ ] **Step 3: テスト緑**
- [ ] **Step 4: Commit** — `fix: _migrated 済みでも抜けキーをユーザー領域へ複写`

---

### Task 5: 文書更新

**Files（`docs/architecture.md` は存在しないので触らない）:**
- Modify: `docs/02-development/architecture.md` L53 付近 **および L176「1 度だけ移す」** — 所在を `userDataKeys.ts`、件数 21、`_migrated` 後もスコープに無いキーは複写、と記述
- Modify: `docs/01-getting-started/ONBOARDING.md` L53（「フラグで 1 度だけ」→ `_migrated` 後もスコープに無いキーは複写）と L127（12 キー制限の記述を 21 キー＋レジストリに）
- Modify: `docs/superpowers/specs/2026-11-07-weekly-work-log-design.md` L54 — 「入れない」除外文を撤回し、`weekly-log-history` は `USER_DATA_KEYS` に含めると書き換え（注記追加のみは不可）
- Modify: `docs/04-reference/features.md` L1018 付近 — `_migrated` を「移行完了で以後スキップ」ではなく「フラグ後も抜けキーは再複写」に直す

- [ ] **Step 1: 上記 4 ファイルを更新**
- [ ] **Step 2: Commit** — `docs: USER_DATA_KEYS 21キー方針を文書に反映`

---

### Task 6: 検証

- [ ] **Step 1: 必須コマンド**

```bash
npm run verify:fast
```

- [ ] **Step 2: 失敗があれば修正して再実行。緑になるまで Task 完了にしない**
