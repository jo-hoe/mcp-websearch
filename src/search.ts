import { SearchError } from "./errors.js";
import { buildRequestBody, buildResponsesRequestBody } from "./request-builder.js";
import { postChatCompletion, postResponses, type HttpDeps } from "./http-client.js";
import { interpretResponse, interpretResponsesResponse } from "./citations.js";
import { isRecord } from "./guards.js";
import type {
  ChatCompletionResponse,
  Config,
  ResponsesResponse,
  SearchInput,
  SearchResult,
  Usage,
} from "./types.js";

// ---------------------------------------------------------------------------
// Chat Completions path
// ---------------------------------------------------------------------------

async function parseChatJson(response: Response): Promise<ChatCompletionResponse> {
  try {
    return (await response.json()) as ChatCompletionResponse;
  } catch {
    throw new SearchError("Search response was not valid JSON.");
  }
}

/** Extracts the assistant message content, or raises if it is missing. */
function extractChatAnswer(response: ChatCompletionResponse): string {
  const content = response.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new SearchError(
      "Search response was malformed: missing assistant message content.",
    );
  }
  return content;
}

/** Extracts a well-formed usage block, or `undefined` when absent. */
function extractChatUsage(response: ChatCompletionResponse): Usage | undefined {
  const usage = response.usage;
  if (!isRecord(usage)) {
    return undefined;
  }
  const { prompt_tokens, completion_tokens, total_tokens } = usage;
  if (
    typeof prompt_tokens !== "number" ||
    typeof completion_tokens !== "number" ||
    typeof total_tokens !== "number"
  ) {
    return undefined;
  }
  return { prompt_tokens, completion_tokens, total_tokens };
}

function buildChatResult(response: ChatCompletionResponse): SearchResult {
  const { answer, citations } = interpretResponse(extractChatAnswer(response), response);
  const model = typeof response.model === "string" ? response.model : undefined;
  const usage = extractChatUsage(response);

  return {
    markdown: answer,
    structured:
      model === undefined
        ? { answer, citations }
        : { answer, citations, model },
    ...(usage !== undefined ? { usage } : {}),
  };
}

// ---------------------------------------------------------------------------
// Responses API path
// ---------------------------------------------------------------------------

async function parseResponsesJson(response: Response): Promise<ResponsesResponse> {
  try {
    return (await response.json()) as ResponsesResponse;
  } catch {
    throw new SearchError("Search response was not valid JSON.");
  }
}

/** Maps Responses API usage fields to the internal Usage shape. */
function extractResponsesUsage(response: ResponsesResponse): Usage | undefined {
  const u = response.usage;
  if (!isRecord(u)) {
    return undefined;
  }
  const input = u.input_tokens;
  const output = u.output_tokens;
  const total = u.total_tokens;
  if (
    typeof input !== "number" ||
    typeof output !== "number" ||
    typeof total !== "number"
  ) {
    return undefined;
  }
  return { prompt_tokens: input, completion_tokens: output, total_tokens: total };
}

function buildResponsesResult(response: ResponsesResponse): SearchResult {
  const { answer, citations } = interpretResponsesResponse(response);

  if (answer.length === 0) {
    throw new SearchError(
      "Search response was malformed: no output_text found in Responses API output.",
    );
  }

  const model = typeof response.model === "string" ? response.model : undefined;
  const usage = extractResponsesUsage(response);

  return {
    markdown: answer,
    structured:
      model === undefined
        ? { answer, citations }
        : { answer, citations, model },
    ...(usage !== undefined ? { usage } : {}),
  };
}

// ---------------------------------------------------------------------------
// Unified entry point
// ---------------------------------------------------------------------------

/**
 * Runs a single search end to end: build the request body, POST it (with
 * retries), then interpret the completion into markdown + structured content
 * and optional usage metadata.
 *
 * Uses the Responses API when `config.apiMode` is `"responses"` or absent
 * (default), and Chat Completions when it is `"chat"`.
 */
export async function runSearch(
  config: Config,
  input: SearchInput,
  deps: HttpDeps = {},
): Promise<SearchResult> {
  const mode = config.apiMode ?? "responses";

  if (mode === "responses") {
    const body = buildResponsesRequestBody(config, input);
    const response = await postResponses(config, body, deps);
    return buildResponsesResult(await parseResponsesJson(response));
  }

  const body = buildRequestBody(config, input);
  const response = await postChatCompletion(config, body, deps);
  return buildChatResult(await parseChatJson(response));
}
