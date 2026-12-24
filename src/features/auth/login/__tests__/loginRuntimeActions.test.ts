import { checkLoginRuntime } from "./loginCases";
import { runLoginPageAction } from "../loginRuntimeActions";

describe("loginRuntimeActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkLoginRuntime({ runLoginPageAction });
});
