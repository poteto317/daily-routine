/**
 * 動いているビルドの ID。next.config.ts がサーバー側のコードだけに埋め込むので、
 * ブラウザ側では使わない（空文字になる）。
 */
export const getAppBuildId = (): string => process.env.APP_BUILD_ID ?? "";
