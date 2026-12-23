import {
  clearLastSignedInUid,
  getLastSignedInUid,
  saveLastSignedInUid,
} from "../lastSignedInUid";
import { getLocalChangeGeneration, getLocalDataUpdatedAt } from "../core";

const failWith = () => {
  throw new Error("QuotaExceededError");
};

describe("lastSignedInUid", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("保存した uid を返し、消すと null に戻る", () => {
    expect(getLastSignedInUid()).toBeNull();
    saveLastSignedInUid("a");
    expect(getLastSignedInUid()).toBe("a");
    saveLastSignedInUid("b");
    expect(getLastSignedInUid()).toBe("b");
    clearLastSignedInUid();
    expect(getLastSignedInUid()).toBeNull();
  });

  it("保存に失敗したら、前のユーザーの記録を残さない", () => {
    saveLastSignedInUid("a");
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(failWith);
    expect(() => saveLastSignedInUid("b")).not.toThrow();
    expect(getLastSignedInUid()).toBeNull();
  });

  it("localStorage に触れなくても例外を投げない", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(failWith);
    jest.spyOn(Storage.prototype, "removeItem").mockImplementation(failWith);
    expect(getLastSignedInUid()).toBeNull();
    expect(() => clearLastSignedInUid()).not.toThrow();
  });

  it("未同期の変更として扱わない", () => {
    const before = [getLocalChangeGeneration(), getLocalDataUpdatedAt()];
    saveLastSignedInUid("a");
    clearLastSignedInUid();
    expect([getLocalChangeGeneration(), getLocalDataUpdatedAt()]).toEqual(
      before,
    );
  });
});
