import { ConfigError } from "./errors.js";
import { ENV } from "./config.js";
import type {
  ChatRequestBody,
  Config,
  ResponsesRequestBody,
  ResponsesWebSearchTool,
  SearchInput,
} from "./types.js";

/**
 * Resolves the model for this call: per-call override wins, else the configured
 * default. If neither exists, raises a clear configuration error.
 */
function resolveModel(config: Config, input: SearchInput): string {
  const model = input.model ?? config.defaultModel;
  if (!model) {
    throw new ConfigError(
      `No model specified: set the ${ENV.model} environment variable or pass ` +
        `a "model" argument to the tool.`,
    );
  }
  return model;
}

/**
 * Builds the JSON body for `{baseUrl}/chat/completions`.
 *
 * Optional inputs are copied to their spec-named fields only when provided, so
 * an absent input never appears in the body.
 */
export function buildRequestBody(
  config: Config,
  input: SearchInput,
): ChatRequestBody {
  const body: ChatRequestBody = {
    model: resolveModel(config, input),
    messages: [
      { role: "system", content: config.systemPrompt },
      { role: "user", content: input.query },
    ],
  };

  return {
    ...body,
    ...(input.max_tokens !== undefined ? { max_tokens: input.max_tokens } : {}),
    ...(input.recency !== undefined
      ? { search_recency_filter: input.recency }
      : {}),
    ...(input.domains !== undefined
      ? { search_domain_filter: input.domains }
      : {}),
  };
}

/**
 * Builds the JSON body for `{baseUrl}/responses` (OpenAI Responses API).
 *
 * Key differences from Chat Completions:
 * - `input` is a plain string (not a messages array)
 * - `instructions` carries the system prompt
 * - `tools` declares the web_search tool; domain filtering goes in `filters`
 * - `max_output_tokens` replaces `max_tokens`
 * - `recency` has no equivalent in the Responses API and is silently omitted
 */
export function buildResponsesRequestBody(
  config: Config,
  input: SearchInput,
): ResponsesRequestBody {
  const tool: ResponsesWebSearchTool = {
    type: "web_search",
    ...(input.domains !== undefined
      ? { filters: { allowed_domains: input.domains } }
      : {}),
  };

  return {
    model: resolveModel(config, input),
    input: input.query,
    instructions: config.systemPrompt,
    tools: [tool],
    ...(input.max_tokens !== undefined
      ? { max_output_tokens: input.max_tokens }
      : {}),
  };
}
