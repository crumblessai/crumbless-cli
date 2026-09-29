# Crumbless MCP — how to use it

> **`mcp.crumbless.ai` is not deployed yet.** The code and OAuth routes exist, but the
> host has not been stood up. Use local stdio from npm or source; local HTTP still runs
> from source. Do not send a Bearer token to that hostname before it resolves to us.
>
> The standalone CLI download contains no MCP files. The npm package installs the
> separate `crumbless-mcp` local stdio launcher on Node.js 22 or newer.


Crumbless exposes a [Model Context Protocol](https://modelcontextprotocol.io) server so coding agents
(Cursor, Claude, etc.) can manage brands, posts, plans, studio, SEO/GEO, and blog — with the **same
OAuth login as the CLI**. There are **no static API tokens**.

```
Your agent
   │  stdio (local)     →  bun run mcp  /  crumbless-mcp
   │  HTTPS (remote)    →  https://mcp.crumbless.ai/mcp  + Bearer
   ▼
Crumbless API  (/api/v1/*)
```

## Quick start

### Option A — Local stdio (simplest)

Install both commands from npm on Node.js 22 or newer:

```bash
npm install -g crumbless-cli
crumbless login
```

Configure Cursor to start the installed local launcher:

```json
{
  "mcpServers": {
    "crumbless": { "command": "crumbless-mcp" }
  }
}
```

Alternatively, clone the source with [Bun](https://bun.sh), run `bun install --frozen-lockfile`,
then configure Cursor with an absolute path to `mcp/stdio.ts`:

```json
{
  "mcpServers": {
    "crumbless": {
      "command": "bun",
      "args": ["run", "/ABS/PATH/to/crumbless-cli/mcp/stdio.ts"]
    }
  }
}
```

Restart Cursor / reload MCP. Call `list_brands`, then use a brand `slug`; call the `login`
tool first if needed. The CLI and local MCP share `~/.config/crumbless/session.json`.

### Option B — Remote HTTP reference (after deployment)

1. Confirm the server is up:

```bash
curl -sS https://mcp.crumbless.ai/health
```

Expect: `{"ok":true,"name":"crumbless-mcp","mcp":"/mcp",...}`.

2. Cursor MCP config:

```json
{
  "mcpServers": {
    "crumbless": {
      "url": "https://mcp.crumbless.ai/mcp"
    }
  }
}
```

3. The host must send **`Authorization: Bearer <access_token>`** on every request.  
   Use the Supabase access token from Crumbless OAuth (same value the CLI stores after `crumbless login`).  
   Without Bearer you get **401** — that is correct, not a crash.

If your client cannot attach Bearer yet, use [mcp-remote](https://www.npmjs.com/package/mcp-remote) or prefer **Option A**.

### Option C — Local HTTP

```bash
bun install
bun run mcp:http
# → http://localhost:8787/mcp
#    http://localhost:8787/health
```

Auth: Bearer **or** the local session file.

## What to call first

1. `list_brands` — discover slugs  
2. `get_dashboard` — brand overview  
3. `list_posts` with status `pending_user` — approval queue  
4. Prefer specific tools (`approve_posts`, `edit_post`, …) over `chat` for precise actions  

Post and article ids accept **short unambiguous prefixes** from list results (same rule as the CLI).

## Tool areas

| Area | Examples |
|------|----------|
| Auth | `login`, `logout`, `whoami`, `list_brands` |
| Posts | `list_posts`, `get_post`, `edit_post`, `approve_posts`, `regenerate_slide`, `make_video` |
| Plans | `get_plan`, `propose_plan`, `plan_week`, `produce_week` |
| Studio | `get_studio`, `add_note`, `research_competitors` |
| Web | `get_seo`, `get_geo`, `generate_article`, `chat` |

Full map: [`skills/crumbless/references/tools.md`](../skills/crumbless/references/tools.md).

## Agent skill (directories / `npx skills`)

Publishable Agent Skill (agentskills.io):

```bash
npx skills add crumblessai/crumbless-cli --skill crumbless
```

Sources: [`skills/crumbless/`](../skills/crumbless/) (`SKILL.md` + `references/`).  
Claude/Codex marketplace plugin (skill + remote MCP): [`plugins/crumbless/`](../plugins/crumbless/) — see [`plugins.md`](plugins.md).

## Auth rules (summary)

| Context | How you authenticate |
|---------|----------------------|
| Local stdio / local HTTP | Browser `login` tool or `crumbless login` → session file |
| Remote HTTP | `Authorization: Bearer <jwt>` required |
| Static API key | **Not supported** |

Protected resource metadata: `GET /.well-known/oauth-protected-resource`.

## Cursor + remote HTTP OAuth

Cursor’s remote MCP connector discovers Crumbless’s authorization server and runs
[Dynamic Client Registration](https://datatracker.ietf.org/doc/html/rfc7591). Some Cursor
builds still register the custom-scheme callback:

```text
cursor://anysphere.cursor-mcp/oauth/callback
```

Crumbless’s `/oauth/register` only accepts **https** or **loopback http** redirect URIs, so that
registration fails with:

```text
Not an https or loopback URI: cursor://anysphere.cursor-mcp/oauth/callback
```

**Workarounds (pick one):**

1. **Prefer local stdio** (recommended) — no remote OAuth handshake. After the npm
   installation above, configure the host to run `crumbless-mcp`, or use the Bun source
   configuration under Option A. Then call the `login` tool (or run `crumbless login` first).

2. **Update Cursor** so MCP OAuth uses the loopback callback
   `http://localhost:8787/callback` (RFC 8252). That URI **is** accepted by Crumbless DCR.

3. **Bearer header** — after `crumbless login`, put the access token from
   `~/.config/crumbless/session.json` in the MCP config `headers.Authorization` (if your Cursor
   build supports headers on URL servers), or bridge with
   [mcp-remote](https://www.npmjs.com/package/mcp-remote).

**Permanent fix (Crumbless app, not this repo):** allowlist Cursor’s known redirect URIs in the
authorization server’s DCR validator (`/oauth/register`), including
`cursor://anysphere.cursor-mcp/oauth/callback` and
`https://www.cursor.com/agents/mcp/oauth/callback`, while keeping loopback `http://localhost`
/ `http://127.0.0.1` allowed.

## Deploy notes (operators)

Vercel project **Root Directory = `mcp`**. Artifacts: `mcp/api/*`, `mcp/vercel.json`.  
Rebuild bundles from repo root: `bun run vercel-build`.  
Optional env: `SENTRY_DSN`, `SUPABASE_SERVICE_ROLE_KEY`, `MCP_PUBLIC_URL`, `PUBLIC_APP_URL`.

## Development

```bash
bun run mcp
bun run mcp:http
bun test
bun run typecheck
npx @modelcontextprotocol/inspector bun run mcp/stdio.ts
```

Architecture: `mcp/stdio.ts` / `mcp/http.ts` + `mcp/api/*.js` → `http-router` → `http-app` → `server` → `lib/api.ts`.
