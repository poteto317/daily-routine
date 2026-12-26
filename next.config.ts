import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";
import { InjectManifest } from "workbox-webpack-plugin";
import path from "path";
import TerserPlugin from "terser-webpack-plugin";
import packageJson from "./package.json";
import {
  SECURITY_HEADERS,
  WORKER_CONTENT_SECURITY_POLICY,
} from "./src/lib/securityHeaders";
import {
  HOME_ENTRY_NAMES,
  collectEntryInitialFiles,
  isHomeShellAsset,
} from "./src/lib/swPrecacheFilter";

const shellFilesByCompilation = new WeakMap<object, Set<string>>();

const nextConfig: NextConfig = {
  reactCompiler: true,
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  // 新しい版の検知（/api/version）に使う。既定の ID は deploymentId があると固定値になる
  generateBuildId: () => randomUUID(),
  typescript: {
    // TypeScript のエラーがあればビルドを失敗させる
    ignoreBuildErrors: false,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      ...["/sw.js", "/firebase-messaging-sw.js"].map((source) => ({
        source,
        headers: [
          {
            key: "Content-Security-Policy",
            value: WORKER_CONTENT_SECURITY_POLICY,
          },
        ],
      })),
    ];
  },
  webpack: (config, { isServer, dev, buildId, webpack }) => {
    // ブラウザ側に埋め込むと、内容が同じでもビルドのたびにファイル名が変わるため、サーバー側だけにする
    if (isServer) {
      config.plugins.push(
        new webpack.DefinePlugin({
          "process.env.APP_BUILD_ID": JSON.stringify(buildId),
        }),
      );
    }

    // プロダクションビルドまたは明示的に有効化されている場合のみService Workerを生成
    if (!isServer && !dev) {
      config.plugins.push(
        new InjectManifest({
          swSrc: path.resolve("./src/service-worker/custom-sw.js"),
          swDest: path.resolve("./public/sw.js"),
          // ビルド成果物のうち、存在しないファイルを除外
          exclude: [
            /\.map$/,
            /^manifest.*\.js$/,
            /_buildManifest\.js$/,
            /_ssgManifest\.js$/,
            /build-manifest\.json$/,
            /react-loadable-manifest\.json$/,
            /middleware-.*\.js$/,
            /next-font-manifest\..*$/,
            /server\//,
          ],
          // 初期表示と認証後のホームのファイルだけを事前キャッシュに入れる（カード #61）
          // 非同期の子を辿ると遅延ページまで入るため、初期チャンク＋auxiliaryFiles のみ
          include: [
            ({ asset, compilation }) => {
              let shell = shellFilesByCompilation.get(compilation);
              if (!shell) {
                shell = collectEntryInitialFiles(
                  compilation.namedChunkGroups,
                  HOME_ENTRY_NAMES,
                );
                shellFilesByCompilation.set(compilation, shell);
              }
              return isHomeShellAsset(asset.name, shell);
            },
          ],
          compileSrc: true,
          // 大きなファイルもキャッシュ対象に含める
          maximumFileSizeToCacheInBytes: 20 * 1024 * 1024, // 20MB
          // デバッグ用: console.logを保持
          webpackCompilationPlugins: [
            new TerserPlugin({
              terserOptions: {
                compress: {
                  drop_console: false,
                },
                mangle: false,
                format: {
                  comments: false,
                  beautify: true,
                },
              },
            }),
          ],
        }),
      );
    }

    return config;
  },
};

export default nextConfig;
