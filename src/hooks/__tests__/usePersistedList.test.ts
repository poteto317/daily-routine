import { act, renderHook } from "@testing-library/react";
import { usePersistedList } from "../usePersistedList";

it("初期化と再読込だけで読み、明示的な保存だけで書く", () => {
  const load = jest.fn(() => ["初期"]);
  const save = jest.fn();
  const { result, rerender } = renderHook(() => usePersistedList(load, save));
  expect(result.current.items).toEqual(["初期"]);
  rerender();
  expect(load).toHaveBeenCalledTimes(1);
  const next = ["編集"];
  act(() => result.current.persist(next));
  expect(result.current.items).toBe(next);
  expect(save.mock.calls[0][0]).toBe(next);
  load.mockReturnValue(["外部変更"]);
  act(() => result.current.reloadItems());
  expect(result.current.items).toEqual(["外部変更"]);
  expect(save).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(2);
});
