# ToDo 選択 ID を setStorageItem 経由にそろえる 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** ToDo 選択 ID の永続化を `getStorageItem` / `setStorageItem` / `removeStorageItem` に寄せ、旧 raw 文字列は安全に移行する（#70）。

**Architecture:** 通常経路は共通口のみ。読込で JSON 値が無いときだけスコープ raw を試し、値はすぐ返し、JSON 書き直しは getSnapshot 外へ遅延。書き直し失敗でも raw を返す。同期 collect には載せない。

**Tech Stack:** TypeScript、Jest（`npm test -- <パス>`）

## Global Constraints

- 選択 ID の書き込みは `skipLocalDataUpdatedAt: true`（失敗通知は通す）。
- weather / homeView / test-matrix は非対象。
- コミットはこのプランでは行わない。
- 作業ブランチ: `feat/todo-selected-id-setStorageItem`。

---

## File Structure

- Modify: `src/features/todo-lists/storage.ts`
- Modify: `src/features/todo-lists/__tests__/selectedTodoList.test.ts`（および storage 関連テスト）

---

### Task 1: 保存・削除・読込を共通口へ + raw 移行

**Files:** `storage.ts`、テスト

**Interfaces:**

```ts
const readScopedRawSelectedId = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getUserScopedKey(SELECTED_TODO_LIST_ID_KEY));
  } catch {
    return null;
  }
};

export const getStoredSelectedTodoListId = (): string | null => {
  const parsed = getStorageItem<string | null>(SELECTED_TODO_LIST_ID_KEY, null);
  if (typeof parsed === "string") return parsed;
  const raw = readScopedRawSelectedId();
  if (raw === null) return null;
  queueMicrotask(() => {
    setStorageItem(SELECTED_TODO_LIST_ID_KEY, raw);
  });
  return raw;
};

export const saveSelectedTodoListId = (id: string | null): void => {
  if (id === null) {
    removeStorageItem(SELECTED_TODO_LIST_ID_KEY);
    removeUnscopedStorageItem(SELECTED_TODO_LIST_ID_KEY);
    return;
  }
  setStorageItem(SELECTED_TODO_LIST_ID_KEY, id);
};
```

- [ ] **Step 1: 次の 4 テストを書いて赤を確認**
  1. `saveSelectedTodoListId("x")` 成功で値は残り、`getLocalDataUpdatedAt` は不変
  2. `Storage.prototype.setItem` を throw させても例外は外へ出ず、`STORAGE_WRITE_FAILED_EVENT` が飛び、時刻は不変（`toThrow` にしない）
  3. スコープキーへ raw `setItem` したあと `getStoredSelectedTodoListId` は同期で raw を返す。呼び出し直後も `setTimeout(0)` 後も `LOCAL_DATA_UPDATED_AT_EVENT` 0 件かつ updatedAt 不変。遅延後に JSON 保存値になる
  4. スコープ＋未スコープ両方に値を入れたあと `saveSelectedTodoListId(null)` で両方消え、時刻不変

Run: `npm test -- src/features/todo-lists/__tests__/selectedTodoList.test.ts`

- [ ] **Step 2: 実装**
- [ ] **Step 3: 緑（同コマンド）**

---

### Task 2: 回帰確認

- [ ] **Step 1:** `npm test -- src/features/todo-lists src/features/sync/__tests__/featureRegistry.test.ts --no-coverage`
- [ ] **Step 2:** `rg 'localStorage\.(setItem|removeItem|getItem)' src/features/todo-lists/storage.ts`  
  Expected: `setItem`/`removeItem` 0 件。`getItem` はスコープ raw の 1 箇所のみ。featureRegistry は selected-todo-list-id が同期 storageKeys から除外のまま。
