import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/features/auth";
import { AppClientProviders } from "./AppClientProviders";
import { RootErrorBoundary } from "@/components/RootErrorBoundary";
import { appConfig } from "@/config";
import { getAppBuildId } from "@/lib/appBuildId";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  title: appConfig.app.title,
  description: appConfig.app.description,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: appConfig.app.shortTitle,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#2563eb",
};

/**
 * Next.jsアプリケーションのルートレイアウト
 * 全ページ共通のHTML構造、フォント、メタデータ、テーマプロバイダー、PWAインストーラーを提供
 * @param {Object} props - コンポーネントのprops
 * @param {React.ReactNode} props.children - 子要素（ページコンテンツ）
 * @returns {Promise<JSX.Element>}
 */
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // next/server を先頭で import すると jsdom のスモークテストが Request 未定義で落ちる。
  // 文書の nonce をリクエストごとに付けるため、ここで静的プリレンダを止める。
  const { connection } = await import("next/server");
  await connection();
  return (
    <html lang="ja">
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <RootErrorBoundary>
          <AppClientProviders appVersion={getAppBuildId()}>
            <AuthProvider>{children}</AuthProvider>
          </AppClientProviders>
        </RootErrorBoundary>
      </body>
    </html>
  );
}
