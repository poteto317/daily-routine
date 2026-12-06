const ENV_KEY = "NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED";

/** テストファイルの読み込み時点の値（復元用） */
const originalValue = process.env[ENV_KEY];

/** 画像添付フラグの環境変数を設定する。undefined なら未設定にする。 */
export const setImagesEnabledEnv = (value: string | undefined): void => {
  if (value === undefined) {
    delete process.env[ENV_KEY];
  } else {
    process.env[ENV_KEY] = value;
  }
};

/** 画像添付フラグの環境変数を、テストファイルの読み込み時点の値に戻す。 */
export const restoreImagesEnabledEnv = (): void => {
  setImagesEnabledEnv(originalValue);
};
