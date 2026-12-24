import { checkLoginMode } from "./loginCases";
import { createLoginModeToggleHandler } from "../loginModeActions";

describe("loginModeActions", () => {
  checkLoginMode({ createLoginModeToggleHandler });
});
