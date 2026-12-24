import type { OperationContext } from "../operations/types";

/** テストごとの基準時刻を保ち、呼び出しごとに空の入力を生成する。 */
export const contextAt =
  (now: Date) =>
  (overrides: Partial<OperationContext> = {}): OperationContext => ({
    data: {},
    query: {},
    body: {},
    now,
    ...overrides,
  });
