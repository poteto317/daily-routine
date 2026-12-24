import { checkMatrixReset } from "./matrixCases";
jest.mock("../initialData", () => ({
  buildInitialData: jest.fn(() => [
    {
      id: "auth",
      title: "認証",
      items: [
        {
          id: "1-1",
          label: "ログイン",
          pc: "unchecked",
          sp: "unchecked",
          note: "",
        },
      ],
    },
  ]),
}));
import { createResetTestMatrixState } from "../testMatrixResetState";

describe("testMatrixResetState", () => {
  checkMatrixReset({ createResetTestMatrixState });
});
