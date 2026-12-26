/** @jest-environment node */
import { createClaudeClient } from "../claudeClient";

afterEach(() => jest.restoreAllMocks());

it("デバッグ環境でも SDK は写真・カテゴリ名・応答本文を記録しない", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ANTHROPIC_LOG: "debug",
  });
  const debug = jest.spyOn(console, "debug").mockImplementation(() => {});
  const reply = { type: "text", text: "架空の支払合計" };
  jest
    .mocked(global.fetch)
    .mockResolvedValueOnce(
      Response.json({ content: [reply], stop_reason: "end_turn" }),
    );
  const client = createClaudeClient("test-only");
  const result = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 32,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/jpeg",
              data: "VEVTVA==",
            },
          },
          { type: "text", text: "架空のカテゴリ" },
        ],
      },
    ],
  });
  expect(result.content).toEqual([reply]);
  expect(debug).not.toHaveBeenCalled();
});
