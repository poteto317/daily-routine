import "./helpers.test.setup";
import { syncRoutinesToFirebase } from "../helpers";
import {
  baseRoutine,
  mockGetFCMToken,
  setupHelpersDefaults,
} from "./helpers.test.setup";

describe("helpers sync", () => {
  const originalFetch = global.fetch;

  beforeEach(setupHelpersDefaults);

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("syncRoutinesToFirebaseの失敗/成功を判定する", async () => {
    mockGetFCMToken.mockResolvedValueOnce(null as never);
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://example.com"),
    ).resolves.toBe(false);

    mockGetFCMToken.mockResolvedValueOnce("token");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    } as never);
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://example.com"),
    ).resolves.toBe(true);
  });
});
