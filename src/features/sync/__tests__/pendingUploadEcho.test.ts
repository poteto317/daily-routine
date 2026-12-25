import {
  acknowledgeUploadEcho,
  expectUploadEcho,
  isUploadEchoMissing,
  resetUploadEchoForTests,
} from "../sync/pendingUploadEcho";

describe("pendingUploadEcho", () => {
  beforeEach(resetUploadEchoForTests);

  it("控えが無ければ、どの内容も古いとみなさない", () => {
    expect(isUploadEchoMissing("user-1", 0)).toBe(false);
  });

  it.each([
    ["user-1", 100, true],
    ["user-1", 200, false],
    ["user-1", 300, true],
    ["user-2", 100, false],
  ])("%s が %i を読んだとき → %s", (userId, lastModified, expected) => {
    expectUploadEcho("user-1", 200);

    expect(isUploadEchoMissing(userId, lastModified)).toBe(expected);
  });

  it("購読に同じ更新時刻が届いたら控えを消し、違う更新時刻では残す", () => {
    expectUploadEcho("user-1", 200);

    acknowledgeUploadEcho(100);
    expect(isUploadEchoMissing("user-1", 100)).toBe(true);
    acknowledgeUploadEcho(200);
    expect(isUploadEchoMissing("user-1", 100)).toBe(false);
  });
});
