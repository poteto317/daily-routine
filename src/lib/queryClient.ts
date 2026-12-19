import { QueryClient } from "@tanstack/react-query";

/**
 * TanStack Query の QueryClient を作る
 * 既存の取得処理に合わせ、失敗時の自動再試行と、画面復帰・再接続時の自動再取得は行わない。
 * 既定ではオフラインの間は取得が始まらず、結果もエラーも返らないので、networkMode で常に実行する
 */
export const createQueryClient = (): QueryClient => {
  return new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: "always",
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
};

let browserQueryClient: QueryClient | undefined;

/**
 * アプリで共有する QueryClient を返す
 * ブラウザでは 1 つを使い回し、サーバーでは呼ぶたびに作る（リクエスト間でデータを共有しないため）
 */
export const getQueryClient = (): QueryClient => {
  if (typeof window === "undefined") {
    return createQueryClient();
  }
  browserQueryClient ??= createQueryClient();
  return browserQueryClient;
};

/** テスト用: 共有の QueryClient を捨て、次の呼び出しで作り直す */
export const resetSharedQueryClient = (): void => {
  browserQueryClient?.clear();
  browserQueryClient = undefined;
};
