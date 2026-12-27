import { asString, isRecord } from "./guards.js";
import { escapeLinkLabel, safeLinkTarget } from "./sanitize.js";
import type {
  ChatCompletionResponse,
  Citation,
  InterpretedAnswer,
  ResponsesResponse,
} from "./types.js";

/** Matches a whole bracketed integer marker, e.g. `[1]` or `[10]`. */
const MARKER_PATTERN = /\[(\d+)\]/g;

const SOURCES_HEADING = "### Sources";

/**
 * Parses structured citation objects (shape A): each has a url and optional
 * title, under `message.extensions.citations`. Entries without a usable, safe
 * web url are skipped, so an unsafe scheme never reaches rendering or structured
 * output. Returns `undefined` when the shape is not an array.
 */
function parseStructuredCitations(raw: unknown): Citation[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const citations: Citation[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const url = asString(entry.url);
    if (!url || safeLinkTarget(url) === undefined) {
      continue;
    }
    const title = asString(entry.title);
    citations.push(title === undefined ? { url } : { url, title });
  }
  return citations;
}

/**
 * Parses plain-url citations (shape B): a top-level array of url strings. Only
 * safe web urls are kept, so the inline rewrite and the Sources list stay
 * consistent and no unsafe scheme is surfaced.
 */
function parsePlainUrls(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  return raw.filter(
    (value): value is string =>
      typeof value === "string" && safeLinkTarget(value) !== undefined,
  );
}

/**
 * Renders one Sources line. A safe web URL becomes a markdown link with an
 * escaped label; an unsafe/unparseable URL degrades to the escaped label as
 * plain text (no link), so a malicious scheme is never emitted.
 */
function renderSourceLine(
  label: string,
  url: string,
  position: number,
): string {
  const safeLabel = escapeLinkLabel(label);
  const target = safeLinkTarget(url);
  return target === undefined
    ? `${position}. ${safeLabel}`
    : `${position}. [${safeLabel}](${target})`;
}

/** Renders a `### Sources` block from `{ label, url }` items numbered 1..n. */
function renderSources(items: readonly { label: string; url: string }[]): string {
  const lines = items.map((item, index) =>
    renderSourceLine(item.label, item.url, index + 1),
  );
  return `${SOURCES_HEADING}\n${lines.join("\n")}`;
}

/** Renders the Sources block for structured citations (title or url label). */
function renderStructuredSources(citations: readonly Citation[]): string {
  return renderSources(
    citations.map((citation) => ({
      label: citation.title ?? citation.url,
      url: citation.url,
    })),
  );
}

/** Renders the Sources block for plain urls as `n. [url](url)`. */
function renderPlainUrlSources(urls: readonly string[]): string {
  return renderSources(urls.map((url) => ({ label: url, url })));
}

/**
 * Rewrites each inline `[n]` marker to `[[n](url)]`, mapping marker `n`
 * (1-based) to the nth url. Markers with no corresponding url are left intact.
 * Matching whole integers keeps `[1]` from corrupting `[10]`/`[11]`.
 */
function rewriteMarkers(answer: string, urls: readonly string[]): string {
  return answer.replace(MARKER_PATTERN, (match, digits: string) => {
    const index = Number.parseInt(digits, 10) - 1;
    const url = urls[index];
    if (url === undefined) {
      return match;
    }
    const target = safeLinkTarget(url);
    // An unsafe URL leaves the marker untouched rather than linking to it.
    return target === undefined ? match : `[[${digits}](${target})]`;
  });
}

function withSources(answer: string, sources: string): string {
  return `${answer}\n\n${sources}`;
}

/** Interprets structured citations when present; otherwise returns undefined. */
function interpretStructured(
  answer: string,
  response: ChatCompletionResponse,
): InterpretedAnswer | undefined {
  const raw = response.choices?.[0]?.message?.extensions?.citations;
  const citations = parseStructuredCitations(raw);
  if (citations === undefined || citations.length === 0) {
    return undefined;
  }
  return { answer: withSources(answer, renderStructuredSources(citations)), citations };
}

/** Interprets plain-url citations when present; otherwise returns undefined. */
function interpretPlainUrls(
  answer: string,
  response: ChatCompletionResponse,
): InterpretedAnswer | undefined {
  const urls = parsePlainUrls(response.citations);
  if (urls === undefined || urls.length === 0) {
    return undefined;
  }
  const rewritten = rewriteMarkers(answer, urls);
  return {
    answer: withSources(rewritten, renderPlainUrlSources(urls)),
    citations: urls.map((url) => ({ url })),
  };
}

/**
 * Interprets a completion into an answer plus citations.
 *
 * Checks the structured shape first, then plain-url; when neither
 * is present, returns the raw answer with no Sources and an empty citation list
 *.
 */
export function interpretResponse(
  answer: string,
  response: ChatCompletionResponse,
): InterpretedAnswer {
  return (
    interpretStructured(answer, response) ??
    interpretPlainUrls(answer, response) ?? { answer, citations: [] }
  );
}

// ---------------------------------------------------------------------------
// OpenAI Responses API citation interpretation
// ---------------------------------------------------------------------------

/**
 * Extracts `url_citation` annotations from a Responses API response.
 *
 * The Responses API surfaces citations as `annotations` on `output_text`
 * content items — no inline `[n]` markers to rewrite. Each annotation with
 * `type === "url_citation"` and a safe web URL becomes a `Citation`.
 */
function parseResponsesAnnotations(annotations: unknown): Citation[] {
  if (!Array.isArray(annotations)) {
    return [];
  }
  const citations: Citation[] = [];
  for (const ann of annotations) {
    if (!isRecord(ann) || ann.type !== "url_citation") {
      continue;
    }
    const url = asString(ann.url);
    if (!url || safeLinkTarget(url) === undefined) {
      continue;
    }
    const title = asString(ann.title);
    citations.push(title === undefined ? { url } : { url, title });
  }
  return citations;
}

/**
 * Interprets an OpenAI Responses API response into an answer + citations.
 *
 * Traverses `output[]` looking for the assistant `message` item, then
 * collects `output_text` content items. Answer text is joined; citations come
 * from `url_citation` annotations. When no citations are present the raw
 * answer is returned with an empty citation list.
 */
export function interpretResponsesResponse(
  response: ResponsesResponse,
): InterpretedAnswer {
  const output = response.output;
  if (!Array.isArray(output)) {
    return { answer: "", citations: [] };
  }

  const textParts: string[] = [];
  const citations: Citation[] = [];

  for (const item of output) {
    collectFromMessageItem(item, textParts, citations);
  }

  const answer = textParts.join("\n\n");
  if (citations.length === 0) {
    return { answer, citations: [] };
  }
  return {
    answer: withSources(answer, renderStructuredSources(citations)),
    citations,
  };
}

/** Collects text and citations from a single Responses API output item. */
function collectFromMessageItem(
  item: unknown,
  textParts: string[],
  citations: Citation[],
): void {
  if (!isRecord(item) || item.type !== "message") {
    return;
  }
  const content = item.content;
  if (!Array.isArray(content)) {
    return;
  }
  for (const contentItem of content) {
    if (!isRecord(contentItem) || contentItem.type !== "output_text") {
      continue;
    }
    const text = asString(contentItem.text);
    if (text !== undefined) {
      textParts.push(text);
    }
    citations.push(...parseResponsesAnnotations(contentItem.annotations));
  }
}
