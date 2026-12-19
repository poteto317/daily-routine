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

const worker = generateWorker();
const origin = "https://app.example";
const setup = () => {
  const importScripts = jest.fn();
  const showNotification = jest.fn();
  const onBackgroundMessage = jest.fn();
  const clients = { matchAll: jest.fn(), openWindow: jest.fn() };
  const clicks: Array<(event: unknown) => void> = [];
  const sdkClick = jest.fn();
  runInNewContext(worker, {
    URL,
    clients,
    importScripts,
    firebase: {
      initializeApp: jest.fn(),
      messaging: () => {
        clicks.push(sdkClick);
        return { onBackgroundMessage };
      },
    },
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (event: unknown) => void) => {
        if (name === "notificationclick") clicks.push(handler);
      },
      registration: { showNotification },
    },
  });
  const click = async () => {
    const close = jest.fn();
    const stopImmediatePropagation = jest.fn();
    const pending: Promise<unknown>[] = [];
    for (const listener of clicks) {
      listener({
        notification: { close },
        stopImmediatePropagation,
        waitUntil: (task: Promise<unknown>) => pending.push(task),
      });
      if (stopImmediatePropagation.mock.calls.length) break;
    }
    await Promise.all(pending);
    expect(close).toHaveBeenCalledTimes(1);
    expect(sdkClick).not.toHaveBeenCalled();
  };
  return {
    importScripts,
    showNotification,
    onBackgroundMessage,
    clients,
    click,
  };
};

it("本体と同じ版の compat SDK を読み込み、背景通知を登録する", () => {
  const { importScripts, onBackgroundMessage } = setup();
  expect(importScripts.mock.calls.flat()).toEqual([
    `https://www.gstatic.com/firebasejs/${version}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${version}/firebase-messaging-compat.js`,
  ]);
  expect(onBackgroundMessage).toHaveBeenCalledTimes(1);
});

it.each([undefined, { routineId: "r1" }])(
  "SDK が表示済みなら再表示しない（data=%j）",
  async (data) => {
    const { showNotification, onBackgroundMessage } = setup();
    const notification = { title: "休憩", body: "水分補給" };
    await showNotification(notification.title, notification);
    await onBackgroundMessage.mock.calls[0][0]({ notification, data });
    expect(showNotification).toHaveBeenCalledTimes(1);
  },
);

it("データだけなら手動で1回表示する", async () => {
  const { showNotification, onBackgroundMessage } = setup();
  await onBackgroundMessage.mock.calls[0][0]({ data: { routineId: "r1" } });
  expect(showNotification).toHaveBeenCalledTimes(1);
  expect(showNotification).toHaveBeenCalledWith(
    "ルーティンのリマインダー",
    expect.objectContaining({ tag: "r1" }),
  );
});

it("既存のアプリに一度だけフォーカスする", async () => {
  const { clients, click } = setup();
  const focus = jest.fn();
  clients.matchAll.mockResolvedValue([{ url: origin + "/", focus }]);
  await click();
  expect(focus).toHaveBeenCalledTimes(1);
  expect(clients.openWindow).not.toHaveBeenCalled();
});

it("アプリが開いていなければルートを一度開く", async () => {
  const { clients, click } = setup();
  clients.matchAll.mockResolvedValue([]);
  await click();
  expect(clients.openWindow).toHaveBeenCalledTimes(1);
  expect(clients.openWindow).toHaveBeenCalledWith(origin + "/");
});
