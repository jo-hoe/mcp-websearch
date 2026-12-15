# Contributing

## Development

```bash
npm install
npm test      # node:test suite (no network)
npm run lint  # oxlint
npm run build # tsc → dist/
```

### Why these tools

- **`node:test`** as the runner: zero extra runtime dependency, built into Node — it
  keeps the dependency surface minimal as the spec asks. `tsx` (dev-only) runs the
  TypeScript tests directly, so there is no build step before testing.
- **`oxlint`** (Rust-based) as the linter: it does not depend on TypeScript or
  `typescript-eslint`, so it stays compatible with the latest TypeScript releases, and
  it is fast.
- **`zod`**: the MCP SDK uses it to define typed tool input/output schemas, which gives
  strong typing and request validation at the tool boundary.

### Testing approach

Unit tests mock HTTP by injecting a stub `fetch` (and a no-op `sleep`) into the code —
**no real network**. Each test name states the behaviour it pins. One opt-in **live
integration test** performs a real call and **auto-skips** unless both `SEARCH_BASE_URL`
and `SEARCH_API_KEY` are set.

## Architecture

See [docs/architecture.md](./docs/architecture.md) for the request flow, retry/backoff,
and citation-interpretation diagrams.

## Releasing

Releases use npm **staged publishing** with **trusted publishing** (OIDC) — CI stages the
release, and a maintainer then approves it with 2FA. There is no long-lived npm token in the
repository; the package has a trusted publisher configured on npmjs.com pointing at this repo
and the `ci.yml` workflow, with only the staged-publish permission granted (direct `npm publish`
is intentionally disabled).

To cut a release:

1. Bump the `version` in `package.json`, commit, and push a matching tag:

   ```bash
   git tag v0.1.1
   git push origin v0.1.1
   ```

2. The tag triggers the `publish` job in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml),
   which runs after lint and tests pass and **stages** the release with
   [provenance](https://docs.npmjs.com/generating-provenance-statements)
   (`npm stage publish --provenance --access public`). The version is **not** public yet.

3. Approve the staged release with your 2FA (proof-of-presence — this step cannot be automated):

   ```bash
   npm stage list                 # find the staged version's <stage-id>
   npm stage view <stage-id>      # optional: inspect what was staged
   npm stage approve <stage-id>   # prompts for your OTP, then publishes publicly
   ```

   (You can also approve or reject from the package page on npmjs.com.)

This keeps a human + 2FA gate on every release: even a compromised workflow can only *stage* a
package, never publish one to the public registry.

> **Note:** `0.1.0` was published directly for the initial bootstrap (before the trusted
> publisher existed). Every release from `0.1.1` onward goes through the staged flow above.
