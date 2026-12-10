/** @jest-environment node */
import { resolveBugReportOwnerAccess } from "../isAnonymousBugReportOwner";

describe("resolveBugReportOwnerAccess", () => {
  it("providerData が空で email が無ければ anonymous_not_allowed", async () => {
    const auth = {
      getUser: jest.fn().mockResolvedValue({
        email: undefined,
        providerData: [],
      }),
    };
    await expect(resolveBugReportOwnerAccess("uid-1", auth)).resolves.toBe(
      "anonymous_not_allowed",
    );
  });

  it("email があれば allowed", async () => {
    const auth = {
      getUser: jest.fn().mockResolvedValue({
        email: "a@example.com",
        providerData: [],
      }),
    };
    await expect(resolveBugReportOwnerAccess("uid-1", auth)).resolves.toBe(
      "allowed",
    );
  });

  it("providerData があれば allowed", async () => {
    const auth = {
      getUser: jest.fn().mockResolvedValue({
        email: null,
        providerData: [{ providerId: "password" }],
      }),
    };
    await expect(resolveBugReportOwnerAccess("uid-1", auth)).resolves.toBe(
      "allowed",
    );
  });

  it("getUser 失敗なら anonymous_not_allowed", async () => {
    const auth = {
      getUser: jest.fn().mockRejectedValue(new Error("lookup failed")),
    };
    await expect(resolveBugReportOwnerAccess("uid-1", auth)).resolves.toBe(
      "anonymous_not_allowed",
    );
  });

  it("ユーザー未存在なら anonymous_not_allowed", async () => {
    const auth = {
      getUser: jest.fn().mockRejectedValue({ code: "auth/user-not-found" }),
    };
    await expect(resolveBugReportOwnerAccess("missing", auth)).resolves.toBe(
      "anonymous_not_allowed",
    );
  });
});
