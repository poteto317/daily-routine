import {
  hasNotificationPermission,
  resolveNotificationPermission,
} from "../notification-permission";

describe("resolveNotificationPermission", () => {
  it("未選択なら渡されたAPIで許可を要求する", async () => {
    const requestPermission = jest.fn().mockResolvedValue("granted");

    await expect(
      resolveNotificationPermission({
        permission: "default",
        requestPermission,
      }),
    ).resolves.toBe("granted");
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it.each(["granted", "denied"] as const)(
    "許可状態が%sなら許可を要求せず現在値を返す",
    async (permission) => {
      const requestPermission = jest.fn();

      await expect(
        resolveNotificationPermission({ permission, requestPermission }),
      ).resolves.toBe(permission);
      expect(requestPermission).not.toHaveBeenCalled();
    },
  );
});

describe("hasNotificationPermission", () => {
  afterEach(() => {
    Object.defineProperty(global.Notification, "permission", {
      value: "default",
      writable: true,
      configurable: true,
    });
  });

  it("Notification APIが存在しない場合はfalseを返す", () => {
    const originalNotification = global.Notification;
    try {
      // @ts-expect-error テストのため意図的にグローバルNotificationを削除する
      delete global.Notification;

      expect(hasNotificationPermission()).toBe(false);
    } finally {
      global.Notification = originalNotification;
    }
  });

  it("permissionがgrantedの場合はtrueを返す", () => {
    Object.defineProperty(global.Notification, "permission", {
      value: "granted",
      configurable: true,
    });

    expect(hasNotificationPermission()).toBe(true);
  });

  it("permissionがgranted以外の場合はfalseを返す", () => {
    Object.defineProperty(global.Notification, "permission", {
      value: "denied",
      configurable: true,
    });

    expect(hasNotificationPermission()).toBe(false);
  });
});
