import { TimeoutError, withTimeout } from "../withTimeout";

describe("withTimeout", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("処理が時間内に完了した場合は結果を返す", async () => {
    const fn = jest.fn().mockResolvedValue("success");

    const promise = withTimeout(fn, 5000, "タイムアウト");
    jest.advanceTimersByTime(100);

    await expect(promise).resolves.toBe("success");
  });

  it("処理が時間内にエラーになった場合はそのエラーをそのまま reject する", async () => {
    const cause = new Error("original error");
    const fn = jest.fn().mockRejectedValue(cause);

    const promise = withTimeout(fn, 5000, "タイムアウト");

    await expect(promise).rejects.toThrow("original error");
  });

  it("指定時間を超過した場合にタイムアウトメッセージで reject する", async () => {
    // 永遠に解決しない Promise
    const fn = jest.fn().mockReturnValue(new Promise(() => {}));

    const promise = withTimeout(fn, 5000, "同期がタイムアウトしました");
    jest.advanceTimersByTime(5001);

    await expect(promise).rejects.toThrow("同期がタイムアウトしました");
  });

  it("処理が完了後はタイマーがクリアされる（メモリリーク防止）", async () => {
    const clearTimeoutSpy = jest.spyOn(globalThis, "clearTimeout");
    const fn = jest.fn().mockResolvedValue("done");

    await withTimeout(fn, 5000, "タイムアウト");

    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    clearTimeoutSpy.mockRestore();
  });

  it("エラー発生後はタイマーがクリアされる（メモリリーク防止）", async () => {
    const clearTimeoutSpy = jest.spyOn(globalThis, "clearTimeout");
    const fn = jest.fn().mockRejectedValue(new Error("fail"));

    await expect(withTimeout(fn, 5000, "タイムアウト")).rejects.toThrow("fail");

    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    clearTimeoutSpy.mockRestore();
  });

  it("タイムアウト後に元の処理が完了しても resolve されない（競合状態防止）", async () => {
    let resolveDelayed!: (value: string) => void;
    const delayedPromise = new Promise<string>((res) => {
      resolveDelayed = res;
    });
    const fn = jest.fn().mockReturnValue(delayedPromise);

    const promise = withTimeout(fn, 5000, "同期がタイムアウトしました");
    jest.advanceTimersByTime(5001);

    // タイムアウトで reject されることを確認
    await expect(promise).rejects.toThrow("同期がタイムアウトしました");

    // タイムアウト後に元の処理が完了しても、settled フラグにより無視される
    resolveDelayed("late success");
    // promise は既に reject 済みのため変化しない（settled = true）
  });

  it("fn が同期的に throw した場合もタイマーがクリアされ reject される", async () => {
    const clearTimeoutSpy = jest.spyOn(globalThis, "clearTimeout");
    const syncError = new Error("sync throw");
    const fn = jest.fn().mockImplementation(() => {
      throw syncError;
    });

    await expect(withTimeout(fn, 5000, "タイムアウト")).rejects.toThrow(
      "sync throw",
    );

    // 同期 throw でもタイマーが確実にクリアされることを確認
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    clearTimeoutSpy.mockRestore();
  });

  it("時間切れでは TimeoutError を投げ、同じエラーを理由に signal を中止する", async () => {
    let signal!: AbortSignal;
    const promise = withTimeout(
      (received) => {
        signal = received;
        return new Promise(() => {});
      },
      5000,
      "時間切れ",
    );
    const settled = promise.catch((error: unknown) => error);
    await Promise.resolve();
    expect(signal.aborted).toBe(false);
    jest.advanceTimersByTime(5000);

    const error = await settled;
    expect(error).toBeInstanceOf(TimeoutError);
    expect(signal.reason).toBe(error);
    expect(() => signal.throwIfAborted()).toThrow(error as Error);
  });

  it("時間内に終わった処理の signal は、時間が過ぎても中止されない", async () => {
    let signal!: AbortSignal;
    await withTimeout(
      async (received) => {
        signal = received;
      },
      5000,
      "時間切れ",
    );
    jest.advanceTimersByTime(10000);

    expect(signal.aborted).toBe(false);
  });
});
