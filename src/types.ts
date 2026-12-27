/**
 * Shared, strongly-typed contracts for the server.
 *
 * Design: every public type is closed and precise (no `any`, no broad unions
 * standing in for "anything"), so both the MCP boundary and the internal
 * pipeline stay type-safe end to end.
 */

/** Recency window accepted by the tool. A closed set — not a free-form string. */
export const RECENCY_VALUES = ["day", "week", "month", "year"] as const;
export type Recency = (typeof RECENCY_VALUES)[number];

/**
 * Validated inputs to a single `web_search` call.
 *
 * Optional fields are typed `T | undefined`: the tool-boundary schema (zod
 * `.optional()`) yields exactly this shape, so the domain type matches what the
 * handler actually receives. Builders treat an `undefined` value as "absent".
 */
export interface SearchInput {
  readonly query: string;
  readonly max_tokens?: number | undefined;
  readonly recency?: Recency | undefined;
  readonly domains?: readonly string[] | undefined;
  readonly model?: string | undefined;
}

/** API mode: which backend protocol to use. */
export type ApiMode = "responses" | "chat";

/** Resolved server configuration (from environment). */
export interface Config {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly defaultModel?: string;
  readonly systemPrompt: string;
  /** Defaults to "responses" when absent. */
  readonly apiMode?: ApiMode;
}

/** A single chat message in the outbound request. */
export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

/**
 * The JSON body POSTed to `{baseUrl}/chat/completions`.
 * Optional fields are omitted entirely when not provided (never sent as null).
 */
export interface ChatRequestBody {
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly max_tokens?: number;
  readonly search_recency_filter?: Recency;
  readonly search_domain_filter?: readonly string[];
}

/** Token accounting from an OpenAI-shaped `usage` block. */
export interface Usage {
  readonly prompt_tokens: number;
  readonly completion_tokens: number;
  readonly total_tokens: number;
}

/** A resolved citation rendered into the Sources list and structured content. */
export interface Citation {
  readonly url: string;
  readonly title?: string;
}

/** Outcome of interpreting a completion: the (possibly rewritten) answer + citations. */
export interface InterpretedAnswer {
  readonly answer: string;
  readonly citations: readonly Citation[];
}

/** Structured content returned alongside the markdown text. */
export interface SearchStructuredContent {
  readonly answer: string;
  readonly citations: readonly Citation[];
  readonly model?: string;
}

/** Full result of a search, ready to be mapped to an MCP tool result. */
export interface SearchResult {
  readonly markdown: string;
  readonly structured: SearchStructuredContent;
  readonly usage?: Usage;
}

/**
 * Minimal structural view of the OpenAI-shaped chat completion we rely on.
 * Fields are optional because upstreams vary; `search.ts` validates presence.
 */
export interface ChatCompletionResponse {
  readonly model?: string;
  readonly usage?: Partial<Usage>;
  readonly citations?: unknown;
  readonly choices?: readonly ChatCompletionChoice[];
}

export interface ChatCompletionChoice {
  readonly message?: ChatCompletionMessage;
}

export interface ChatCompletionMessage {
  readonly content?: string;
  readonly extensions?: {
    readonly citations?: unknown;
  };
}

// ---------------------------------------------------------------------------
// OpenAI Responses API types
// ---------------------------------------------------------------------------

/** Tool entry for the Responses API request. */
export interface ResponsesWebSearchTool {
  readonly type: "web_search";
  readonly filters?: {
    readonly allowed_domains?: readonly string[];
  };
}

/**
 * The JSON body POSTed to `{baseUrl}/responses`.
 * Optional fields are omitted entirely when not provided.
 */
export interface ResponsesRequestBody {
  readonly model: string;
  readonly input: string;
  readonly instructions?: string;
  readonly tools: readonly [ResponsesWebSearchTool];
  readonly max_output_tokens?: number;
}

/** A `url_citation` annotation from a Responses API output_text item. */
export interface ResponsesAnnotation {
  readonly type: string;
  readonly url?: unknown;
  readonly title?: unknown;
  readonly start_index?: unknown;
  readonly end_index?: unknown;
}

/** A content item within a Responses API output message. */
export interface ResponsesContentItem {
  readonly type?: string;
  readonly text?: unknown;
  readonly annotations?: unknown;
}

/** An item in the Responses API `output` array. */
export interface ResponsesOutputItem {
  readonly type?: string;
  readonly role?: string;
  readonly content?: unknown;
}

/** Token accounting from a Responses API `usage` block. */
export interface ResponsesUsage {
  readonly input_tokens?: number;
  readonly output_tokens?: number;
  readonly total_tokens?: number;
}

/** Minimal structural view of the OpenAI Responses API response we rely on. */
export interface ResponsesResponse {
  readonly model?: string;
  readonly output?: unknown;
  readonly usage?: ResponsesUsage;
}
