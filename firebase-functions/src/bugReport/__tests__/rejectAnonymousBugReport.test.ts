/** @jest-environment node */
import { FieldValue } from "../../adminSdk";
import { createFakeFirestore } from "../../agentApi/__tests__/fakeFirestore";
import { rejectAnonymousBugReport } from "../rejectAnonymousBugReport";

const reportPath = "bugReports/report";
const report = { uid: "anon-user", description: "不具合の内容" };

describe("rejectAnonymousBugReport", () => {
  it.each(["pending", "processing"])(
    "status が %s なら拒否の内容を書いて true を返す",
    async (status) => {
      const { db, get } = createFakeFirestore({
        [reportPath]: { ...report, status },
      });

      await expect(rejectAnonymousBugReport(db, "report")).resolves.toBe(true);

      expect(get(reportPath)).toEqual({
        ...report,
        status: "error",
        errorCode: "anonymous_not_allowed",
        updatedAt: FieldValue.serverTimestamp(),
      });
    },
  );

  it.each([
    { status: "issued", issueNumber: 7 },
    { status: "error", errorCode: "quota_exceeded" },
    {},
  ])("%j の報告は上書きせず false を返す", async (storedFields) => {
    const stored = { ...report, ...storedFields };
    const { db, get, writes } = createFakeFirestore({ [reportPath]: stored });

    await expect(rejectAnonymousBugReport(db, "report")).resolves.toBe(false);

    expect(get(reportPath)).toEqual(stored);
    expect(writes).toEqual([]);
  });

  it("報告が無ければ何も書かず false を返す", async () => {
    const { db, writes } = createFakeFirestore({});

    await expect(rejectAnonymousBugReport(db, "report")).resolves.toBe(false);

    expect(writes).toEqual([]);
  });
});
