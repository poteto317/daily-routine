# 運動記録の再読込で内容が変わらない場合に再描画しない 実装プラン

> 設計書: `docs/superpowers/specs/2026-12-12-workout-reload-unchanged-design.md`
> 対象カード: スクラムかんばん #60

**目的:** `useWorkoutTrackerDataState` の `reload` で、内容が変わらない場合は前の配列参照を返し、保存イベントで不要な再描画を起こさない。

**方針:** 保存形式・読み取り関数・購読処理は変えない。変更は `useWorkoutTrackerDataState.ts` の `reload` と既存テストへの追記のみ。

## 気をつける知見（手順 4）

- L-453 同一ハンドラ内で古いクロージャの state を基準に保存しない → 比較は更新関数（`prev => ...`）の中で行う。
- L-692 同値で再描画を省いても、描画時に求める値（日付・時刻）が reload の再描画に依存していないことを確認する。確認結果: `useWorkoutTrackerPageState` は records を `groupWorkoutRecordsByDate` に渡すだけで日付依存の描画値は無く、フォームの日付は `useWorkoutRecordFormValuesState` の state 側にある（問題なし）。
- L-481 参照変化で更新時刻を進めない → この hook は参照変化で何もしない。

## タスク

### タスク 1: 失敗するテストを書く（RED）

ファイル: `src/features/workout-tracker/__tests__/useWorkoutTrackerDataState.test.tsx`

- [ ] 既存の `jest.mock` の `getAllWorkoutRecords` は `mockReturnValue` で同一参照を返すため、新規テストでは `mockImplementation(() => [{ ...record }])` を使う（呼び出しごとに新しい配列とオブジェクト）。
- [ ] 追加位置: 既存の `describe("useWorkoutTrackerDataState", ...)` ブロック内、67 行目の `});`（describe の閉じ）の直前に置く。`describe` の外（69 行目の購読解除テスト以降）には置かない。
- [ ] テスト A「保存内容が変わらないまま reload すると records の参照が変わらない」を追加する。
  - 初回 `renderHook` → `const first = result.current.records`
  - `act(() => result.current.reload())`
  - `expect(result.current.records).toBe(first)`
- [ ] テスト B「exercises も同様に参照が変わらない」を追加する（`getWorkoutExercises` のモックは既存の定義をそのまま使い、参照比較する）。
- [ ] テスト C「内容が変わったら新しい内容になり参照も変わる」を追加する。
  - 途中で `mockImplementation(() => [{ ...record, weightKg: 70 }])` に切り替えて reload。
  - `expect(result.current.records).not.toBe(first)` と内容の確認。
- [ ] テスト D「保存イベントでも内容が同じなら参照が変わらない」を追加する。冒頭で `mockGetAllWorkoutRecords.mockImplementation(() => [{ ...record }])` を明示する（`jest.clearAllMocks()` は実装を消さないため、直前のテストの実装を引き継がないようにする）。`LOCAL_DATA_UPDATED_AT_EVENT` を dispatch する。
- [ ] テストを実行し、A・B・D が **RED（失敗）** することを確かめる。
  - 実行: `npm test -- src/features/workout-tracker/__tests__/useWorkoutTrackerDataState.test.tsx`（`test` スクリプトは `TZ=Asia/Tokyo` 付きで jest を呼ぶため、`npx jest` は使わない）
  - 失敗しなければ、テストが偽の緑になっているので直す。

### タスク 2: 実装（GREEN）

ファイル: `src/features/workout-tracker/page/useWorkoutTrackerDataState.ts`

- [ ] 内容の比較関数を同ファイル内に非公開で定義する（`JSON.stringify` の一致で判定。順序依存は安全側。設計書の決めたこと5）。
  ```ts
  const isSameJson = (a: unknown, b: unknown): boolean =>
    JSON.stringify(a) === JSON.stringify(b);
  ```
- [ ] `reload` を次のように変える。`reload` の依存配列は `[]` のまま。
  ```ts
  const reload = useCallback(() => {
    const nextRecords = getAllWorkoutRecords();
    const nextExercises = getWorkoutExercises();
    setRecords((prev) => (isSameJson(prev, nextRecords) ? prev : nextRecords));
    setExercises((prev) => (isSameJson(prev, nextExercises) ? prev : nextExercises));
  }, []);
  ```
- [ ] テストを実行し、タスク 1 のテストがすべて GREEN になり、既存テストも通ることを確かめる。

### タスク 3: 検証

- [ ] `npm run lint`
- [ ] `npm run typecheck`（存在しなければ `npx tsc --noEmit`）
- [ ] `npm test -- src/features/workout-tracker`（運動記録の既存テストすべて。`npm test` と同じ設定で走る）
- [ ] `npm test`（全体）
- [ ] 失敗があれば直してから次へ進む。

## 完了条件

- 追加テスト A〜D が通る（A・B・D は実装前に RED を確認済み）。
- 既存の運動記録テストと全体テストが通る。
- lint・typecheck が通る。

## 非対象

設計書の非対象と同じ（保存形式の分割、統計ページ、`getStorageItem` のキャッシュ）。
