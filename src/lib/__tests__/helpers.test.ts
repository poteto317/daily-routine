import { getTokenRetrievalFailedMessage } from "../helpers";

describe("getTokenRetrievalFailedMessage", () => {
  it("置換の特殊な文字を含むエラーの内容もそのまま入る", () => {
    expect(getTokenRetrievalFailedMessage("A$&B$'C")).toContain("A$&B$'C");
  });
});
