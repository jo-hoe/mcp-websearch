# @jo-hoe/mcp-websearch

[![npm version](https://img.shields.io/npm/v/@jo-hoe/mcp-websearch.svg)](https://www.npmjs.com/package/@jo-hoe/mcp-websearch)
[![npm downloads](https://img.shields.io/npm/dm/@jo-hoe/mcp-websearch.svg)](https://www.npmjs.com/package/@jo-hoe/mcp-websearch)
[![install size](https://img.shields.io/npm/unpacked-size/@jo-hoe/mcp-websearch.svg)](https://www.npmjs.com/package/@jo-hoe/mcp-websearch)
[![node](https://img.shields.io/node/v/@jo-hoe/mcp-websearch.svg)](https://www.npmjs.com/package/@jo-hoe/mcp-websearch)
[![types](https://img.shields.io/npm/types/@jo-hoe/mcp-websearch.svg)](https://www.npmjs.com/package/@jo-hoe/mcp-websearch)
[![CI](https://github.com/jo-hoe/mcp-websearch/actions/workflows/ci.yml/badge.svg)](https://github.com/jo-hoe/mcp-websearch/actions/workflows/ci.yml)
[![Coverage Status](https://coveralls.io/repos/github/jo-hoe/mcp-websearch/badge.svg?branch=main)](https://coveralls.io/github/jo-hoe/mcp-websearch?branch=main)
[![license](https://img.shields.io/npm/l/@jo-hoe/mcp-websearch.svg)](./LICENSE)

Give your AI assistant live web search — no install, one config block.

A lightweight **stdio [MCP](https://modelcontextprotocol.io) server** that adds a `web_search`
tool to any MCP-compatible client (Claude Code, Claude Desktop, Cursor, VS Code, Cline, …).
Uses the **OpenAI Responses API** by default; set `SEARCH_API_MODE=chat` for Perplexity
and other OpenAI-compatible backends.

---

## Quickstart (under 60 seconds)

> **Example using [OpenAI](https://platform.openai.com/api-keys).**
> Replace the key and model for any other OpenAI-compatible search backend.
> See [Alternative: Perplexity](#alternative-perplexity) for a Perplexity example.

**1. Get an OpenAI API key** at <https://platform.openai.com/api-keys>.

**2. Add this to your MCP config** (see [Client configuration](#client-configuration) for where each client's file lives):

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "your-openai-key",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

> `SEARCH_API_MODE` defaults to `"responses"` (OpenAI Responses API), so you don't need to set it for OpenAI.
> For Perplexity and other OpenAI-compatible backends, add `"SEARCH_API_MODE": "chat"` — see [Alternative: Perplexity](#alternative-perplexity).

**3. Restart your client** and ask something like:

> *"Search the web for the latest Node.js LTS release notes."*
> *"Find recent CVEs for the hono framework, limit to the last week."*
> *"Search only on docs.python.org for asyncio best practices."*

The server launches on demand via `npx` — no prior install needed.

---

## Tool: `web_search`

| Parameter    | Type                                     | Required | Description                                               |
| ------------ | ---------------------------------------- | -------- | --------------------------------------------------------- |
| `query`      | `string`                                 | **yes**  | The search query.                                         |
| `max_tokens` | `integer`                                | no       | Cap on the length of the generated answer.                |
| `recency`    | `"day" \| "week" \| "month" \| "year"`   | no       | Restrict results to the given recency window. **Chat mode only** — silently ignored in Responses API mode. |
| `domains`    | `string[]`                               | no       | Restrict results to these domains only.                   |
| `model`      | `string`                                 | no       | Per-call model override (overrides `SEARCH_MODEL` env var). |

**Returns:**

- **Text content** — markdown answer with a `### Sources` block when citations are present.
- **Structured content** — `{ answer, citations: [{ title?, url }], model? }`.
- **Usage metadata** — `{ prompt_tokens, completion_tokens, total_tokens }` when the backend provides it.

**Example prompts:**

```
Search the web for the latest release of @modelcontextprotocol/sdk.
```
```
Find CVEs published this week for express.js (recency: week).
```
```
Search only on developer.mozilla.org for the Fetch API AbortController docs.
```

> **What to expect:** answer quality depends on your backend. Search-capable models like
> OpenAI `gpt-5-search-api` or Perplexity `sonar` search live and return citations. Standard
> chat models (e.g. `gpt-4o`) answer from training data only — stale and sourceless for this
> use case. See [Choosing a backend](#choosing-a-backend).

---

## Configuration (environment variables)

| Variable               | Required | Description                                                                   |
| ---------------------- | -------- | ----------------------------------------------------------------------------- |
| `SEARCH_BASE_URL`      | **yes**  | Base URL of the OpenAI-compatible API (e.g. `https://api.openai.com/v1`).     |
| `SEARCH_API_KEY`       | **yes**  | Bearer token sent as `Authorization: Bearer <key>`.                           |
| `SEARCH_MODEL`         | no*      | Default model name. \*Required unless every call passes a `model` argument.   |
| `SEARCH_API_MODE`      | no       | `"responses"` (default) for OpenAI Responses API; `"chat"` for Chat Completions (Perplexity, etc.). |
| `SEARCH_SYSTEM_PROMPT` | no       | Overrides the built-in concise-answer system prompt.                          |

If `SEARCH_API_KEY` or `SEARCH_BASE_URL` is missing, the tool raises a clear error naming
the variable to set. If neither `SEARCH_MODEL` nor a per-call `model` is provided, it raises
a configuration error at request time.

---

## Client configuration

All clients use the same `mcpServers` JSON shape. The only difference is the file location
and how they handle API key interpolation.

> **Keep your API key out of committed files.** Use `${SEARCH_API_KEY}` (or the
> client-specific equivalent below) so the key lives in your environment. See
> [SECURITY.md](./SECURITY.md#how-to-provide-the-api-key-best--simplest) for all
> options (env files, secret managers, Docker secrets).

### Claude Code

Add to `.mcp.json` in your project root (project scope), or run
`claude mcp add -s user web-search -- npx -y @jo-hoe/mcp-websearch` for a global
(user-scope) install. The CLI writes user-scope servers to `~/.claude.json`;
note that `~/.claude/settings.json` is not read for MCP servers.

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${SEARCH_API_KEY}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

### Claude Desktop

Edit `claude_desktop_config.json`:

- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "your-api-key",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

> Claude Desktop does not interpolate `${VAR}` — paste the literal key or use an
> env file approach described in [SECURITY.md](./SECURITY.md).

### Cursor

Edit `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (workspace):

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${env:SEARCH_API_KEY}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

### VS Code (Copilot)

Add to `.mcp.json` in your workspace root, or to the user-level `mcp-config.json`:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${input:search-api-key}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

VS Code also supports a workspace-native `.vscode/mcp.json` with a `servers` key and
explicit `"type": "stdio"`:

```json
{
  "servers": {
    "web-search": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${input:search-api-key}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

### Cline (VS Code extension)

Add to Cline's MCP settings (`cline_mcp_settings.json`):

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${env:SEARCH_API_KEY}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

---

## Run with Docker

A distroless image is published to the GitHub Container Registry. Run it interactively:

```bash
docker run -i --rm \
  -e SEARCH_BASE_URL=https://api.openai.com/v1 \
  -e SEARCH_API_KEY="$SEARCH_API_KEY" \
  -e SEARCH_MODEL=gpt-5-search-api \
  ghcr.io/jo-hoe/mcp-websearch
```

Or launch it from an MCP client config:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "docker",
      "args": [
        "run", "-i", "--rm",
        "-e", "SEARCH_BASE_URL",
        "-e", "SEARCH_API_KEY",
        "-e", "SEARCH_MODEL",
        "ghcr.io/jo-hoe/mcp-websearch"
      ],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${SEARCH_API_KEY}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

> Passing `-e SEARCH_API_KEY` (name only) forwards the value from the client's `env`
> block without baking it into `args`. For other key-supply methods see
> [SECURITY.md](./SECURITY.md#docker-specifics).

To build locally: clone the repo, run `npm install && npm run build`, then
`docker build -t mcp-websearch .`.

---

## Run from source

```bash
git clone https://github.com/jo-hoe/mcp-websearch.git
cd mcp-websearch
npm install
npm run build
```

Then reference the built entry directly in your client config:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-websearch/dist/index.js"],
      "env": {
        "SEARCH_BASE_URL": "https://api.openai.com/v1",
        "SEARCH_API_KEY": "${SEARCH_API_KEY}",
        "SEARCH_MODEL": "gpt-5-search-api"
      }
    }
  }
}
```

---

## Choosing a backend

The answer quality depends entirely on whether the backend model searches the web.
This server only forwards the query and formats whatever comes back.

| Backend | Base URL | Model | `SEARCH_API_MODE` | Live search |
|---|---|---|---|---|
| **OpenAI** (default) | `https://api.openai.com/v1` | `gpt-5-search-api` | `responses` (default) | ✅ |
| **Perplexity** | `https://api.perplexity.ai` | `sonar`, `sonar-pro` | `chat` | ✅ |
| Standard chat model (e.g. `gpt-4o`) | any | any | `chat` | ❌ training data only |

Point this server at a backend whose model performs retrieval, or you get a plain,
uncited answer from training data.

## Alternative: Perplexity

[Perplexity](https://www.perplexity.ai/settings/api) is a search-native alternative using the
Chat Completions protocol. Its `sonar` and `sonar-pro` models return citations out of the box
and support the `recency` and `domains` tool parameters.

Set `SEARCH_API_MODE=chat` to use the Chat Completions path:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "@jo-hoe/mcp-websearch"],
      "env": {
        "SEARCH_BASE_URL": "https://api.perplexity.ai",
        "SEARCH_API_KEY": "your-perplexity-key",
        "SEARCH_MODEL": "sonar-pro",
        "SEARCH_API_MODE": "chat"
      }
    }
  }
}
```

Get a Perplexity API key at <https://www.perplexity.ai/settings/api>.

---

## Limits and edge cases

- **No streaming** — the server waits for the full response before returning.
- **Retry / backoff:** up to 3 attempts on HTTP 429, any 5xx, and network/timeout errors,
  with capped exponential backoff (honours a parseable `Retry-After` header). Other 4xx
  errors are surfaced immediately and not retried.
- **Citations (Responses API mode):** extracted from `url_citation` annotations on `output_text`
  items in the `output[]` array. Each annotation with a safe web URL becomes a source entry.
- **Citations (Chat mode):** rendered from whichever shape the backend returns — structured
  `message.extensions.citations`, plain `response.citations` url strings (inline `[n]`
  markers are rewritten to `[[n](url)]`), or neither (raw answer, empty citation list).
- **`recency` parameter:** supported in Chat mode only — silently omitted in Responses API mode.
- **Result size:** controlled by `max_tokens` and your backend's limits — no server-side cap.
- **Access:** read-only (`readOnlyHint: true`). The tool never writes to any resource.

For the request-flow, retry, and citation-interpretation diagrams see
[docs/architecture.md](https://github.com/jo-hoe/mcp-websearch/blob/main/docs/architecture.md).

---

## How it works

The `web_search` tool builds the appropriate request body for the configured API mode
(Responses API or Chat Completions), POSTs it to your backend with retry/backoff, interprets
the response into citations, and returns markdown + structured content + usage metadata.

---

## Development

See [CONTRIBUTING.md](https://github.com/jo-hoe/mcp-websearch/blob/main/CONTRIBUTING.md)
for how to build, test, and lint from source, and the release process.

## License

MIT — see [LICENSE](./LICENSE).
