/** @jest-environment node */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { version } from "firebase/package.json";

const root = resolve(__dirname, "../../..");

const generateWorker = () => {
  const cwd = mkdtempSync(join(tmpdir(), "fcm-worker-"));
  try {
    for (const path of [
      "public/firebase-messaging-sw.template.js",
      "src/service-worker/custom-sw/jstDate.js",
    ]) {
      mkdirSync(dirname(join(cwd, path)), { recursive: true });
      copyFileSync(join(root, path), join(cwd, path));
    }
    execFileSync(
      process.execPath,
      [join(root, "tools/generate-firebase-messaging-sw.mjs")],
      {
        cwd,
        env: {
          NODE_ENV: "test",
          NEXT_PUBLIC_FIREBASE_API_KEY: "test",
          NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "example.invalid",
          NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-test",
          NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-test.invalid",
          NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123",
          NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abcd",
        },
      },
    );
    return readFileSync(join(cwd, "public/firebase-messaging-sw.js"), "utf8");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
};

it("本体と同じ版の compat SDK を読み込み、バックグラウンド通知を表示する", async () => {
  const importScripts = jest.fn();
  const showNotification = jest.fn();
  const onBackgroundMessage = jest.fn();
  runInNewContext(generateWorker(), {
    importScripts,
    firebase: {
      initializeApp: jest.fn(),
      messaging: () => ({ onBackgroundMessage }),
    },
    self: { addEventListener: jest.fn(), registration: { showNotification } },
  });

  expect(importScripts.mock.calls.flat()).toEqual([
    `https://www.gstatic.com/firebasejs/${version}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${version}/firebase-messaging-compat.js`,
  ]);
  expect(onBackgroundMessage).toHaveBeenCalledTimes(1);
  await onBackgroundMessage.mock.calls[0][0]({
    notification: { title: "休憩", body: "水分補給" },
    data: { routineId: "r1" },
  });
  expect(showNotification).toHaveBeenCalledWith(
    "休憩",
    expect.objectContaining({ body: "水分補給", tag: "r1" }),
  );
});
