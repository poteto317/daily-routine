/** @jest-environment node */
import Anthropic from "@anthropic-ai/sdk";
import { IdentifyError } from "../identifyError";
import {
  createClaudeIdentifySender,
  identifyWithClaude,
  type IdentifyResponse,
  type IdentifySender,
} from "../identifyWithClaude";

const mockCreate = jest.fn();

// SDK のコンストラクタと beta.messages.create だけを差し替える（エラーの型は本物を使う）
jest.mock("@anthropic-ai/sdk", () => {
  const actual = jest.requireActual("@anthropic-ai/sdk");
  const constructor = jest.fn(() => ({
    beta: { messages: { create: mockCreate } },
  }));
  return {
    ...actual,
    __esModule: true,
    default: Object.assign(constructor, {
      APIError: actual.APIError,
      APIConnectionError: actual.APIConnectionError,
      APIConnectionTimeoutError: actual.APIConnectionTimeoutError,
      APIUserAbortError: actual.APIUserAbortError,
      AnthropicError: actual.AnthropicError,
    }),
  };
});

const MockedAnthropic = Anthropic as unknown as jest.Mock;
const request = {
  image: "/9j/AAAA",
  exercises: Array.from({ length: 7 }, (_, i) => ({
    id: `e${i + 1}`,
    name: `種目${i + 1}`,
  })),
};
const reply = (
  indexes: number[],
  overrides: Partial<IdentifyResponse> = {},
): IdentifyResponse => ({
  stop_reason: "end_turn",
  content: [{ type: "text", text: JSON.stringify({ indexes }) }],
  ...overrides,
});
const sending = (response: IdentifyResponse) =>
  jest.fn<ReturnType<IdentifySender>, Parameters<IdentifySender>>(
    async () => response,
  );

describe("identifyWithClaude", () => {
  it("モデル・フォールバック・構造化出力を指定し、画像と番号つきの種目名を渡す", async () => {
    const send = sending(reply([1]));
    await identifyWithClaude(request, send);

    const [sent] = send.mock.calls[0];
    expect(sent).toMatchObject({
      model: "claude-opus-5-6",
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: { properties: { indexes: { type: "array" } } },
        },
      },
    });
    expect(sent.messages).toEqual([
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/jpeg",
              data: request.image,
            },
          },
          {
            type: "text",
            text: expect.stringContaining("1. 種目1\n2. 種目2\n"),
          },
        ],
      },
    ]);
  });

  it("番号を順序を保って id にし、範囲外と重複を除いて 5 件までにする", async () => {
    const send = sending(reply([3, 0, 8, -1, 3, 1, 7, 2, 4, 5]));
    await expect(identifyWithClaude(request, send)).resolves.toEqual([
      "e3",
      "e1",
      "e7",
      "e2",
      "e4",
    ]);
  });

  it("当てはまるものがなければ空を返す", async () => {
    await expect(
      identifyWithClaude(request, sending(reply([]))),
    ).resolves.toEqual([]);
  });

  it("フォールバックした場合は最後の text を読む", async () => {
    const send = sending(
      reply([], {
        content: [
          { type: "text", text: '{"indexes":[' },
          { type: "fallback" },
          { type: "text", text: '{"indexes":[2]}' },
        ],
      }),
    );
    await expect(identifyWithClaude(request, send)).resolves.toEqual(["e2"]);
  });

  it.each<[string, Partial<IdentifyResponse>]>([
    ["refusal", { stop_reason: "refusal" }],
    ["max_tokens", { stop_reason: "max_tokens" }],
    ["unexpected_stop", { stop_reason: null }],
    ["no_text_output", { content: [{ type: "thinking" }] }],
    ["invalid_output", { content: [{ type: "text", text: "not json" }] }],
    [
      "invalid_output",
      { content: [{ type: "text", text: '{"indexes":["1"]}' }] },
    ],
  ])("%s の応答は、その分類のエラーにする", async (reason, overrides) => {
    await expect(
      identifyWithClaude(request, sending(reply([1], overrides))),
    ).rejects.toEqual(new IdentifyError(reason));
  });

  it.each([
    ["timeout", Object.assign(new Error("secret"), { name: "TimeoutError" })],
    ["unknown(TypeError)", new TypeError("secret")],
  ])("送信の失敗は %s に分類し、元の本文を含めない", async (reason, error) => {
    const send: IdentifySender = async () => {
      throw error;
    };
    const thrown = await identifyWithClaude(request, send).catch((e) => e);
    expect(thrown).toBeInstanceOf(IdentifyError);
    expect(thrown.reason).toBe(reason);
    expect(thrown.message).not.toContain("secret");
  });
});

describe("createClaudeIdentifySender", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("45 秒のタイムアウトと再試行なしで、beta.messages.create に signal を渡す", async () => {
    const timeoutSpy = jest.spyOn(AbortSignal, "timeout");
    const response = reply([1]);
    mockCreate.mockResolvedValue(response);

    mockCreate.mockClear();
    const send = createClaudeIdentifySender("sk-ant-test");
    await expect(identifyWithClaude(request, send)).resolves.toEqual(["e1"]);
    await expect(identifyWithClaude(request, send)).resolves.toEqual(["e1"]);
    expect(timeoutSpy).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[1][1].signal).toBe(
      timeoutSpy.mock.results[1].value,
    );
    expect(mockCreate.mock.calls[1][1].signal).not.toBe(
      mockCreate.mock.calls[0][1].signal,
    );

    expect(MockedAnthropic).toHaveBeenCalledWith({
      apiKey: "sk-ant-test",
      baseURL: "https://api.anthropic.com",
      authToken: null,
      logLevel: "off",
      fetchOptions: { redirect: "error" },
      timeout: 45_000,
      maxRetries: 0,
    });
    expect(timeoutSpy).toHaveBeenCalledWith(45_000);
    expect(mockCreate.mock.calls[0][1].signal).toBe(
      timeoutSpy.mock.results[0].value,
    );
  });
});
