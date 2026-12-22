# 設定画面の重複ラベル削除 実装プラン

設計: `docs/superpowers/specs/2026-12-23-settings-duplicate-notification-label-design.md`

## Task 1: 失敗するテストを書く

- [ ] `src/features/settings/__tests__/DefaultAndPomodoroSection.test.tsx` を新規作成し、次を検証する。
  - `screen.getAllByText(DEFAULT_NOTIFICATION_FIELD.label)` が 1 件
  - `screen.getByLabelText(DEFAULT_NOTIFICATION_FIELD.label)` が入力欄（`type="number"`）を返す（アクセシブル名に「Beta」が混ざらない）
  - `screen.getByText("Beta")` がちょうど 1 件あり、`<label>` の外にある
- [ ] `TZ=Asia/Tokyo npx jest src/features/settings/__tests__/DefaultAndPomodoroSection.test.tsx` が、ラベル 2 件で失敗することを確認する。

## Task 2: 実装する

- [ ] `src/features/settings/components/NumberInputField.tsx`: `labelAdornment?: ReactNode` を追加して `LabeledField` に渡す。`labelClassName` は `labelAdornment` があるとき `mb-2` を付けない。
- [ ] `src/features/settings/components/DefaultAndPomodoroSection.tsx`: 外側の `<div>` と `<label>` を削除し、Beta の `<span>` を `labelAdornment` として渡す。
- [ ] Task 1 のテストが通ることを確認する。

## Task 3: 検証する

- [ ] `npm run format:check` / `npm run lint` / `npm run typecheck` / `npm test` / `npm run tailwind:scan` / `npm run build` がすべて通る。
