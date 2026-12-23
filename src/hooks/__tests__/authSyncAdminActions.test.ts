import type { User } from "firebase/auth";
import { syncAdminStatus } from "@/hooks/authSyncAdminActions";

const createUser = (
  overrides: Partial<Pick<User, "uid" | "email" | "isAnonymous">> = {},
): User =>
  ({
    uid: "user-1",
    email: "user@example.com",
    isAnonymous: false,
    ...overrides,
  }) as User;

describe("authSyncAdminActions", () => {
  it("管理者状態を同期できる", async () => {
    const setIsAdmin = jest.fn();
    const setIsAdminLoading = jest.fn();
    const ensureAccountRecord = jest.fn().mockResolvedValue(undefined);
    const checkIsAdmin = jest.fn().mockResolvedValue(true);

    await syncAdminStatus({
      user: createUser(),
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord,
      checkIsAdmin,
      isMounted: () => true,
      getCurrentUserId: () => "user-1",
    });

    expect(ensureAccountRecord).toHaveBeenCalledWith(
      "user-1",
      "user@example.com",
      false,
    );
    expect(checkIsAdmin).toHaveBeenCalledWith("user-1");
    expect(setIsAdmin).toHaveBeenCalledWith(true);
    expect(setIsAdminLoading).toHaveBeenCalledWith(false);
  });

  it("管理者同期で失敗した場合はfalseへフォールバックする", async () => {
    const setIsAdmin = jest.fn();
    const setIsAdminLoading = jest.fn();

    await syncAdminStatus({
      user: createUser(),
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord: jest.fn().mockRejectedValue(new Error("fail")),
      checkIsAdmin: jest.fn(),
      isMounted: () => true,
      getCurrentUserId: () => "user-1",
    });

    expect(setIsAdmin).toHaveBeenCalledWith(false);
    expect(setIsAdminLoading).toHaveBeenCalledWith(false);
  });

  it("アンマウント後は管理者状態を更新しない", async () => {
    const setIsAdmin = jest.fn();
    const setIsAdminLoading = jest.fn();

    await syncAdminStatus({
      user: createUser(),
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord: jest.fn().mockResolvedValue(undefined),
      checkIsAdmin: jest.fn().mockResolvedValue(true),
      isMounted: () => false,
      getCurrentUserId: () => "user-1",
    });

    expect(setIsAdmin).not.toHaveBeenCalled();
    expect(setIsAdminLoading).not.toHaveBeenCalled();
  });

  it("UID が切り替わっていたら状態を更新しない（成功パス）", async () => {
    const setIsAdmin = jest.fn();
    const setIsAdminLoading = jest.fn();

    await syncAdminStatus({
      user: createUser({ uid: "user-1" }),
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord: jest.fn().mockResolvedValue(undefined),
      checkIsAdmin: jest.fn().mockResolvedValue(true),
      isMounted: () => true,
      getCurrentUserId: () => "other-user",
    });

    expect(setIsAdmin).not.toHaveBeenCalled();
    // ローディング開始は行うが、UID 不一致のため完了時の更新は行わない
    expect(setIsAdminLoading).toHaveBeenCalledTimes(1);
    expect(setIsAdminLoading).toHaveBeenCalledWith(true);
  });

  it("UID が切り替わっていたら状態を更新しない（エラーパス）", async () => {
    const setIsAdmin = jest.fn();
    const setIsAdminLoading = jest.fn();

    await syncAdminStatus({
      user: createUser({ uid: "user-1" }),
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord: jest.fn().mockRejectedValue(new Error("fail")),
      checkIsAdmin: jest.fn(),
      isMounted: () => true,
      getCurrentUserId: () => "other-user",
    });

    expect(setIsAdmin).not.toHaveBeenCalled();
    // ローディング開始は行うが、UID 不一致のため完了時の更新は行わない
    expect(setIsAdminLoading).toHaveBeenCalledTimes(1);
    expect(setIsAdminLoading).toHaveBeenCalledWith(true);
  });

  describe("記録の確認と管理者の読み取りを同時に始める", () => {
    const setUp = () => {
      const record = Promise.withResolvers<void>();
      const admin = Promise.withResolvers<boolean>();
      const setIsAdmin = jest.fn();
      const setIsAdminLoading = jest.fn();
      const ensureAccountRecord = jest.fn(() => record.promise);
      const checkIsAdmin = jest.fn(() => admin.promise);
      const synced = syncAdminStatus({
        user: createUser(),
        setIsAdmin,
        setIsAdminLoading,
        ensureAccountRecord,
        checkIsAdmin,
        isMounted: () => true,
        getCurrentUserId: () => "user-1",
      });
      return {
        record,
        admin,
        setIsAdmin,
        setIsAdminLoading,
        ensureAccountRecord,
        checkIsAdmin,
        synced,
      };
    };
    const flush = () => new Promise((resolve) => setTimeout(resolve));

    it.each(["record", "admin"] as const)(
      "%s が先に終わっても、両方が揃うまで管理者にしない",
      async (first) => {
        const { record, admin, setIsAdmin, setIsAdminLoading, ...rest } =
          setUp();
        expect(rest.ensureAccountRecord).toHaveBeenCalledTimes(1);
        expect(rest.checkIsAdmin).toHaveBeenCalledTimes(1);

        if (first === "record") record.resolve();
        else admin.resolve(true);
        await flush();
        expect(setIsAdmin).not.toHaveBeenCalled();
        expect(setIsAdminLoading.mock.calls).toEqual([[true]]);

        record.resolve();
        admin.resolve(true);
        await rest.synced;
        expect(setIsAdmin.mock.calls).toEqual([[true]]);
        expect(setIsAdminLoading).toHaveBeenLastCalledWith(false);
      },
    );

    it.each(["record", "admin"] as const)(
      "%s だけが失敗しても、管理者にしない",
      async (failed) => {
        const { record, admin, setIsAdmin, setIsAdminLoading, synced } =
          setUp();
        if (failed === "record") {
          admin.resolve(true);
          record.reject(new Error("fail"));
        } else {
          record.resolve();
          admin.reject(new Error("fail"));
        }
        await synced;
        expect(setIsAdmin.mock.calls).toEqual([[false]]);
        expect(setIsAdminLoading).toHaveBeenLastCalledWith(false);
      },
    );
  });
});
