import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { runSearch } from "../src/search.js";
import { SearchError } from "../src/errors.js";
import {
  TEST_CONFIG,
  TEST_CONFIG_RESPONSES,
  jsonResponse,
  textResponse,
  stubFetch,
  noSleep,
} from "./helpers.js";

function completion(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    model: "test-model",
    choices: [{ message: { content: "An answer." } }],
    ...overrides,
  };
}

/** Builds a minimal Responses API response with the given output items. */
function responsesResponse(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    model: "test-model",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [
          {
            type: "output_text",
            text: "An answer.",
            annotations: [],
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("search (orchestration)", () => {
  it("structured content carries answer, citations, and model", async () => {
    const stub = stubFetch([
      jsonResponse(
        completion({
          choices: [
            {
              message: {
                content: "Answer.",
                extensions: { citations: [{ title: "T", url: "https://x.test" }] },
              },
            },
          ],
        }),
      ),
    ]);

    const result = await runSearch(TEST_CONFIG, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.equal(result.structured.model, "test-model");
    assert.deepEqual(result.structured.citations, [{ title: "T", url: "https://x.test" }]);
    assert.match(result.markdown, /### Sources/);
    assert.equal(result.structured.answer, result.markdown);
  });

  it("usage metadata is present when the response includes a usage block", async () => {
    const stub = stubFetch([
      jsonResponse(
        completion({
          usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        }),
      ),
    ]);

    const result = await runSearch(TEST_CONFIG, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.deepEqual(result.usage, {
      prompt_tokens: 10,
      completion_tokens: 20,
      total_tokens: 30,
    });
  });

  it("usage metadata is absent when the response has no usage block", async () => {
    const stub = stubFetch([jsonResponse(completion({}))]);

    const result = await runSearch(TEST_CONFIG, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.equal(result.usage, undefined);
  });

  it("model is absent from structured content when the response omits it", async () => {
    const stub = stubFetch([
      jsonResponse({ choices: [{ message: { content: "Answer." } }] }),
    ]);

    const result = await runSearch(TEST_CONFIG, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.equal(result.structured.model, undefined);
  });

  it("a malformed response (missing message content) raises a clear SearchError", async () => {
    const stub = stubFetch([jsonResponse({ choices: [{ message: {} }] })]);

    await assert.rejects(
      () => runSearch(TEST_CONFIG, { query: "q" }, { fetchImpl: stub.fetchImpl, sleep: noSleep }),
      (error: unknown) => {
        assert.ok(error instanceof SearchError);
        assert.match(error.message, /malformed/i);
        return true;
      },
    );
  });

  it("a non-JSON response body raises a clear SearchError", async () => {
    const stub = stubFetch([textResponse("<html>not json</html>", { status: 200 })]);

    await assert.rejects(
      () => runSearch(TEST_CONFIG, { query: "q" }, { fetchImpl: stub.fetchImpl, sleep: noSleep }),
      (error: unknown) => {
        assert.ok(error instanceof SearchError);
        assert.match(error.message, /json/i);
        return true;
      },
    );
  });
});

describe("search (Responses API mode)", () => {
  it("extracts answer text from output_text content item", async () => {
    const stub = stubFetch([jsonResponse(responsesResponse())]);

    const result = await runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.equal(result.structured.answer, "An answer.");
    assert.equal(result.markdown, "An answer.");
    assert.equal(result.structured.model, "test-model");
  });

  it("url_citation annotations produce correct citations and Sources block", async () => {
    const stub = stubFetch([
      jsonResponse(
        responsesResponse({
          output: [
            {
              type: "message",
              role: "assistant",
              content: [
                {
                  type: "output_text",
                  text: "The answer.",
                  annotations: [
                    {
                      type: "url_citation",
                      title: "My Source",
                      url: "https://example.com/page",
                      start_index: 0,
                      end_index: 3,
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ),
    ]);

    const result = await runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.deepEqual(result.structured.citations, [
      { title: "My Source", url: "https://example.com/page" },
    ]);
    assert.match(result.markdown, /### Sources/);
    assert.match(result.markdown, /My Source/);
  });

  it("usage maps input_tokens/output_tokens to prompt_tokens/completion_tokens", async () => {
    const stub = stubFetch([
      jsonResponse(
        responsesResponse({
          usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
        }),
      ),
    ]);

    const result = await runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.deepEqual(result.usage, {
      prompt_tokens: 10,
      completion_tokens: 20,
      total_tokens: 30,
    });
  });

  it("usage is absent when the response has no usage block", async () => {
    const stub = stubFetch([jsonResponse(responsesResponse())]);

    const result = await runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.equal(result.usage, undefined);
  });

  it("a malformed response with no output_text raises a clear SearchError", async () => {
    const stub = stubFetch([jsonResponse({ model: "test-model", output: [] })]);

    await assert.rejects(
      () => runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
        fetchImpl: stub.fetchImpl,
        sleep: noSleep,
      }),
      (error: unknown) => {
        assert.ok(error instanceof SearchError);
        assert.match(error.message, /malformed/i);
        return true;
      },
    );
  });

  it("a non-JSON response body raises a clear SearchError", async () => {
    const stub = stubFetch([textResponse("<html>not json</html>", { status: 200 })]);

    await assert.rejects(
      () => runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
        fetchImpl: stub.fetchImpl,
        sleep: noSleep,
      }),
      (error: unknown) => {
        assert.ok(error instanceof SearchError);
        assert.match(error.message, /json/i);
        return true;
      },
    );
  });

  it("POSTs to the /responses endpoint, not /chat/completions", async () => {
    const stub = stubFetch([jsonResponse(responsesResponse())]);

    await runSearch(TEST_CONFIG_RESPONSES, { query: "q" }, {
      fetchImpl: stub.fetchImpl,
      sleep: noSleep,
    });

    assert.match(stub.calls[0]?.url ?? "", /\/responses$/);
    assert.ok(!(stub.calls[0]?.url ?? "").includes("/chat/completions"));
  });
});
