# Architecture

Internal design of `mcp-websearch`. These diagrams use Mermaid, which renders on GitHub.

## Request flow

```mermaid
flowchart LR
    client["MCP client"]
    subgraph server["mcp-websearch (stdio)"]
        direction LR
        rb["request-builder<br/>build JSON body<br/>(omit absent optionals)"]
        hc["http-client<br/>POST + retry"]
        cit["citations<br/>interpret completion"]
        res["result<br/>markdown + structured<br/>+ usage"]
        rb --> hc --> cit --> res
    end
    backend["OpenAI-compatible<br/>/chat/completions"]

    client -->|"web_search(query, …)"| rb
    hc -->|"POST + Bearer token"| backend
    backend -->|"chat completion"| hc
    res -->|"tool result"| client
```

## Retry / backoff

Up to **3 attempts**, retrying on HTTP 429, any 5xx, and network/timeout errors with
capped exponential backoff (honouring a parseable `Retry-After` header). Other 4xx
responses are surfaced immediately and not retried.

```mermaid
flowchart TD
    start(["POST attempt n"]) --> resp{"outcome?"}
    resp -->|"2xx"| ok(["return response"])
    resp -->|"4xx (not 429)"| fail(["raise SearchError now"])
    resp -->|"429 / 5xx / network"| retryable{"attempts left?"}
    retryable -->|"no"| exhaust(["raise SearchError"])
    retryable -->|"yes"| wait["wait: Retry-After<br/>else capped backoff"]
    wait --> start
```

## Citation interpretation

The server renders citations from whichever shape the backend returns (structured is
checked first):

- **Structured** (`message.extensions.citations`): a `### Sources` list of
  `<n>. [<title>](<url>)`. A citation with no title uses its url as the link text.
- **Plain urls** (`<response>.citations`): inline numeric markers like `[1]` in the
  answer are rewritten to `[[1](url)]`, and a `### Sources` list of `<n>. [<url>](<url>)`
  is appended. Markers are matched as whole integers, so rewriting `[1]` never corrupts
  `[10]` or `[11]`; a marker with no matching url is left untouched.
- **Neither**: the raw answer is returned with no `### Sources` block and an empty
  citation list.

```mermaid
flowchart TD
    a["assistant message content"] --> s{"message.extensions<br/>.citations present?"}
    s -->|"yes"| structured["render ### Sources<br/>n. [title|url](url)"]
    s -->|"no"| p{"response.citations<br/>(url strings) present?"}
    p -->|"yes"| plain["rewrite [n] → [[n](url)]<br/>+ append ### Sources"]
    p -->|"no"| none["raw answer<br/>no Sources, empty list"]
```
