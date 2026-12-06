import {
  mockBatch,
  mockRunTransaction,
  mockTransaction,
  mockWriteBatch,
  setupAccountServiceMocks,
} from "./accountService.test.setup";
import {
  createAccountRecord,
  deleteAccountRecord,
  ensureAccountRecord,
  updateAccountRecord,
} from "../accountService";

describe("accountService mutations", () => {
  beforeEach(setupAccountServiceMocks);

  it("プロフィールと管理者権限を一括で保存する", async () => {
    await createAccountRecord("u1", {
      email: "a@example.com",
      displayName: "alice",
      isAdmin: true,
    });

    expect(mockBatch.set).toHaveBeenCalledWith(
      { path: "accounts/u1" },
      expect.objectContaining({
        email: "a@example.com",
        displayName: "alice",
        isAdmin: false,
        isAnonymous: false,
        isTestUser: false,
      }),
    );
    expect(mockBatch.set).toHaveBeenCalledWith(
      { path: "accountAdminGrants/u1" },
      {},
    );
    expect(mockBatch.commit).toHaveBeenCalledTimes(1);
  });

  it("表示名変更では権限を書き込まない", async () => {
    await updateAccountRecord("u1", { displayName: "new-name" });

    expect(mockBatch.update).toHaveBeenCalledWith(
      { path: "accounts/u1" },
      { updatedAt: expect.any(String), displayName: "new-name" },
    );
    expect(mockBatch.set).not.toHaveBeenCalled();
    expect(mockBatch.delete).not.toHaveBeenCalled();
    expect(mockBatch.commit).toHaveBeenCalledTimes(1);
  });

  it("剥奪では対象の権限を削除する", async () => {
    await updateAccountRecord("u1", { isAdmin: false });
    expect(mockBatch.delete).toHaveBeenCalledWith({
      path: "accountAdminGrants/u1",
    });
    expect(mockBatch.commit).toHaveBeenCalledTimes(1);
  });

  it("対象プロフィールと権限を一括で削除する", async () => {
    await deleteAccountRecord("u9");
    expect(mockBatch.delete).toHaveBeenCalledWith({ path: "accounts/u9" });
    expect(mockBatch.delete).toHaveBeenCalledWith({
      path: "accountAdminGrants/u9",
    });
    expect(mockBatch.commit).toHaveBeenCalledTimes(1);
  });

  it("再試行時は先に作成されたプロフィールに書き込まない", async () => {
    mockTransaction.get
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => true });
    mockRunTransaction.mockImplementationOnce(async (_db, run) => {
      await run(mockTransaction as never);
      return run(mockTransaction as never);
    });

    await ensureAccountRecord("u1", "a@example.com", false);

    expect(mockTransaction.get).toHaveBeenCalledTimes(2);
    expect(mockTransaction.set).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a@example.com", false, false],
    ["test@example.com", false, true],
    [null, true, false],
  ])(
    "本人登録は一般権限を保存する（%s）",
    async (email, anonymous, testUser) => {
      mockTransaction.get.mockResolvedValue({ exists: () => false });

      await ensureAccountRecord("u2", email, anonymous);

      expect(mockTransaction.set).toHaveBeenCalledWith(
        { path: "accounts/u2" },
        expect.objectContaining({
          isAdmin: false,
          isAnonymous: anonymous,
          isTestUser: testUser,
        }),
      );
    },
  );

  describe("更新での管理者権限の付与", () => {
    // 同じ batch で、更新と付与を書いてから 1 回だけ commit することを確かめる
    const expectSingleBatchCommittedAfterWrites = () => {
      expect(mockWriteBatch).toHaveBeenCalledTimes(1);
      expect(mockBatch.commit).toHaveBeenCalledTimes(1);
      const commitOrder = mockBatch.commit.mock.invocationCallOrder[0];
      expect(mockBatch.update.mock.invocationCallOrder[0]).toBeLessThan(
        commitOrder,
      );
      expect(mockBatch.set.mock.invocationCallOrder[0]).toBeLessThan(
        commitOrder,
      );
    };

    it("付与では対象の権限を空のドキュメントで書き、プロフィールには権限を書かない", async () => {
      await updateAccountRecord("u1", { isAdmin: true });

      expect(mockBatch.set).toHaveBeenCalledTimes(1);
      expect(mockBatch.set).toHaveBeenCalledWith(
        { path: "accountAdminGrants/u1" },
        {},
      );
      expect(mockBatch.delete).not.toHaveBeenCalled();
      // プロフィールに isAdmin を書かないことを、update の回数（別の update で書かない）と
      // 値の全体（objectContaining では紛れても通る）で確かめる
      expect(mockBatch.update).toHaveBeenCalledTimes(1);
      expect(mockBatch.update).toHaveBeenCalledWith(
        { path: "accounts/u1" },
        { updatedAt: expect.any(String) },
      );
      expectSingleBatchCommittedAfterWrites();
    });

    it("表示名の変更と付与を同時に指定すると、表示名を更新して権限を書く", async () => {
      await updateAccountRecord("u1", { displayName: "x", isAdmin: true });

      expect(mockBatch.update).toHaveBeenCalledTimes(1);
      expect(mockBatch.update).toHaveBeenCalledWith(
        { path: "accounts/u1" },
        { updatedAt: expect.any(String), displayName: "x" },
      );
      expect(mockBatch.set).toHaveBeenCalledTimes(1);
      expect(mockBatch.set).toHaveBeenCalledWith(
        { path: "accountAdminGrants/u1" },
        {},
      );
      expect(mockBatch.delete).not.toHaveBeenCalled();
      expectSingleBatchCommittedAfterWrites();
    });

    it("付与の commit が失敗すると、同じ失敗で reject する", async () => {
      const failure = new Error("permission-denied");
      mockBatch.commit.mockRejectedValueOnce(failure);

      await expect(updateAccountRecord("u1", { isAdmin: true })).rejects.toBe(
        failure,
      );
    });
  });
});
