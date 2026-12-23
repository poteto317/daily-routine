/** 履歴の操作・API キー・不具合報告などの、通信を伴う操作 1 回あたりの上限 (ms) */
export const OPERATION_TIMEOUT_MS = 30_000;

/** withTimeout の時間切れ。ほかの失敗と見分けるために使う */
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TimeoutError";
  }
}

/**
 * 指定した非同期処理に時間の上限を付ける。
 * 時間内に終わらなければ TimeoutError で reject し、同じエラーを理由に signal を中止する。
 * 処理そのものは止まらないので、処理の側で次の通信や端末への保存の前に
 * signal.throwIfAborted() を呼び、時間切れの後に進まないようにする。
 */
export const withTimeout = <T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const controller = new AbortController();

    const timer = setTimeout(() => {
      const error = new TimeoutError(timeoutMessage);
      controller.abort(error);
      reject(error);
    }, timeoutMs);

    // then の中で呼び、fn が同期的に throw した場合もタイマーを止める
    Promise.resolve()
      .then(() => fn(controller.signal))
      .finally(() => clearTimeout(timer))
      .then(resolve, reject);
  });
