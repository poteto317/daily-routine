jest.mock("workbox-expiration", () => ({
  ExpirationPlugin: jest.fn(),
}));
jest.mock("workbox-precaching", () => ({
  precacheAndRoute: jest.fn(),
}));
jest.mock("workbox-routing", () => ({
  registerRoute: jest.fn(),
}));
jest.mock("workbox-strategies", () => ({
  NetworkFirst: jest.fn(),
  StaleWhileRevalidate: jest.fn(),
}));
jest.mock("../custom-sw/logToClient", () => ({
  logToClient: jest.fn(),
}));
jest.mock("../custom-sw/schedulerControl", () => ({
  handleSchedulerMessage: jest.fn(),
}));
jest.mock("../custom-sw/notificationClickHandler", () => ({
  handleNotificationClick: jest.fn(),
}));
jest.mock("../custom-sw/warmDocumentCache", () => ({
  DOCUMENT_CACHE_NAME: "test-cache",
  warmDocumentCache: jest.fn().mockResolvedValue(undefined),
}));

import { precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkFirst, StaleWhileRevalidate } from "workbox-strategies";
import { handleSchedulerMessage } from "../custom-sw/schedulerControl";
import { handleNotificationClick } from "../custom-sw/notificationClickHandler";
import { warmDocumentCache } from "../custom-sw/warmDocumentCache";

describe("custom-sw", () => {
  const listeners = {};

  beforeAll(async () => {
    global.self.addEventListener = jest.fn((event, handler) => {
      listeners[event] = handler;
    });
    global.self.skipWaiting = jest.fn();
    global.self.clients = {
      claim: jest.fn().mockResolvedValue(undefined),
    };
    await import("../custom-sw.js");
  });

  const strategiesFor = (destination, sameOrigin) =>
    registerRoute.mock.calls
      .filter(([matches]) => matches({ request: { destination }, sameOrigin }))
      .map(([, strategy]) => strategy);

  it.each(["script", "style"])(
    "%s は自サイトだけをキャッシュし、外部の読み込みはブラウザーに任せる",
    (destination) => {
      expect(strategiesFor(destination, true)).toEqual([
        expect.any(StaleWhileRevalidate),
      ]);
      expect(strategiesFor(destination, false)).toEqual([]);
    },
  );

  it("HTML はネットワーク優先で、API 通信はキャッシュしない", () => {
    expect(strategiesFor("document", true)).toEqual([expect.any(NetworkFirst)]);
    expect(strategiesFor("", true)).toEqual([]);
    expect(strategiesFor("", false)).toEqual([]);
  });

  it("ルートの事前キャッシュとルーティングを設定し各イベントリスナーを登録する", async () => {
    expect(precacheAndRoute).toHaveBeenCalled();
    expect(registerRoute).toHaveBeenCalled();
    // 応答が遅いだけのときも、待ち続けずにキャッシュした HTML へ切り替える
    expect(NetworkFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        cacheName: "test-cache",
        networkTimeoutSeconds: 3,
      }),
    );
    expect(listeners.install).toBeDefined();
    expect(listeners.activate).toBeDefined();
    expect(listeners.message).toBeDefined();
    expect(listeners.notificationclick).toBe(handleNotificationClick);

    // install イベントをトリガー
    listeners.install();
    expect(global.self.skipWaiting).toHaveBeenCalled();

    // activate イベントをトリガー
    const mockWaitUntil = jest.fn();
    await listeners.activate({ waitUntil: mockWaitUntil });
    expect(mockWaitUntil).toHaveBeenCalled();
    await mockWaitUntil.mock.calls[0][0];
    expect(global.self.clients.claim).toHaveBeenCalled();
    expect(warmDocumentCache).toHaveBeenCalled();

    // message イベントをトリガー
    listeners.message({ data: { type: "TEST_MSG" } });
    expect(handleSchedulerMessage).toHaveBeenCalled();
  });
});
