import { resolveSnapshotPayload } from "../sync/resolveSnapshotPayload";
import { createSyncPayloadFixture } from "./sync.test.fixtures";

describe("resolveSnapshotPayload", () => {
  const payload = createSyncPayloadFixture();
  const legacy = createSyncPayloadFixture({
    todoLists: [],
  });

  it("payload があればそれを返す", () => {
    expect(
      resolveSnapshotPayload(legacy, { exists: true, data: payload }),
    ).toBe(payload);
  });

  it("payload が無ければ旧親 data を返す", () => {
    expect(
      resolveSnapshotPayload(legacy, { exists: false }),
    ).toBe(legacy);
  });

  it("どちらも無ければ null", () => {
    expect(resolveSnapshotPayload(undefined, { exists: false })).toBeNull();
    expect(
      resolveSnapshotPayload(undefined, { exists: true, data: undefined }),
    ).toBeNull();
  });
});
