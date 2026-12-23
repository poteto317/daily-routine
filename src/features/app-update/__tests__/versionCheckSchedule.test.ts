import { startVersionCheckSchedule } from "../versionCheckSchedule";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("前の確認が終わるまで次を始めず、止めた後は呼ばない", async () => {
  const check = jest
    .fn<Promise<void>, []>()
    .mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(resolve, 5)),
    )
    .mockResolvedValue(undefined);
  const stop = startVersionCheckSchedule(check);

  document.dispatchEvent(new Event("visibilitychange"));
  expect(check).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(5);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(check).toHaveBeenCalledTimes(2);

  stop();
  document.dispatchEvent(new Event("visibilitychange"));
  await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
  expect(check).toHaveBeenCalledTimes(2);
});
