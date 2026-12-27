import { ConfigError } from "./errors.js";
import { DEFAULT_SYSTEM_PROMPT } from "./constants.js";
import type { ApiMode, Config } from "./types.js";

/** Environment variable names. Generic — no vendor baked in. */
export const ENV = {
  baseUrl: "SEARCH_BASE_URL",
  apiKey: "SEARCH_API_KEY",
  model: "SEARCH_MODEL",
  systemPrompt: "SEARCH_SYSTEM_PROMPT",
  apiMode: "SEARCH_API_MODE",
} as const;

type Env = Record<string, string | undefined>;

function requireValue(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new ConfigError(
      `Missing required configuration: set the ${name} environment variable.`,
    );
  }
  return value;
}

function optionalValue(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function parseApiMode(raw: string | undefined): ApiMode | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === "responses" || raw === "chat") {
    return raw;
  }
  throw new ConfigError(
    `Invalid value for ${ENV.apiMode}: "${raw}". Must be "responses" or "chat".`,
  );
}

/**
 * Builds the resolved {@link Config} from the given environment.
 *
 * `baseUrl` and `apiKey` are mandatory; a missing value raises a
 * {@link ConfigError} naming the variable. `model` is optional here — the
 * absence of both a default model and a per-call override is validated later,
 * at request-build time, so a per-call `model` can still satisfy it.
 *
 * `SEARCH_API_MODE` defaults to `"responses"` when absent; set to `"chat"`
 * for Perplexity and other OpenAI-compatible `/chat/completions` backends.
 */
export function loadConfig(env: Env = process.env): Config {
  const baseUrl = requireValue(env, ENV.baseUrl).replace(/\/+$/, "");
  const apiKey = requireValue(env, ENV.apiKey);
  const defaultModel = optionalValue(env, ENV.model);
  const systemPrompt = optionalValue(env, ENV.systemPrompt) ?? DEFAULT_SYSTEM_PROMPT;
  const apiMode = parseApiMode(optionalValue(env, ENV.apiMode));

  return {
    baseUrl,
    apiKey,
    systemPrompt,
    ...(defaultModel !== undefined ? { defaultModel } : {}),
    ...(apiMode !== undefined ? { apiMode } : {}),
  };
}
