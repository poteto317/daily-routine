import { claimAutoReload, hasUserInteracted } from "../pageReload";

const setUserActivation = (value: unknown) =>
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value,
  });

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  jest.restoreAllMocks();
  Reflect.deleteProperty(navigator, "userActivation");
});

describe("hasUserInteracted", () => {
  it.each([true, false])("hasBeenActive が %s ならその値", (hasBeenActive) => {
    setUserActivation({ hasBeenActive });
    expect(hasUserInteracted()).toBe(hasBeenActive);
  });

  it("判定できないブラウザでは操作済みとして扱う", () => {
    setUserActivation(undefined);
    expect(hasUserInteracted()).toBe(true);
  });
});

describe("claimAutoReload", () => {
  it("版ごとに 1 回だけ許し、別の版を挟んでも記録を保つ", () => {
    expect(claimAutoReload("a")).toBe(true);
    expect(claimAutoReload("b")).toBe(true);
    expect(claimAutoReload("a")).toBe(false);
    expect(claimAutoReload("b")).toBe(false);
  });

  it("記録できなければ許さない", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(claimAutoReload("a")).toBe(false);
  });
});
