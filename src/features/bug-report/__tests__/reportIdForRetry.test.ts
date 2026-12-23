import { createReportIdForRetry } from "../reportIdForRetry";

const setup = () => {
  let count = 0;
  return createReportIdForRetry(() => `id-${++count}`);
};

describe("createReportIdForRetry", () => {
  it("同じ利用者の同じ内容には同じ ID を返し、終わった後は新しい ID にする", () => {
    const ids = setup();
    const input = { description: "A" };

    expect(ids.get("u", input)).toBe("id-1");
    expect(ids.get("u", { ...input })).toBe("id-1");
    ids.clear("id-1");
    expect(ids.get("u", input)).toBe("id-2");
  });

  it("先に始めた送信が後から終わっても、次の報告の ID を消さない", () => {
    const ids = setup();
    const first = ids.get("u", { description: "A" });
    const second = ids.get("u", { description: "B" });

    ids.clear(first);

    expect(ids.get("u", { description: "B" })).toBe(second);
  });
});
