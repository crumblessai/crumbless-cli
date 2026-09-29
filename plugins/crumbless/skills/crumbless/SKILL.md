---
name: crumbless
description: >-
  Operate Crumbless (social media AI autopilot) via MCP tools or the crumbless CLI:
  brands, posts, plans, studio, SEO/GEO, blog, and AI chat. Use when the user
  mentions Crumbless, crumbless.ai, approving social posts, editorial plans,
  SEO/GEO audits, or managing brand content from an agent.
license: AGPL-3.0-or-later
compatibility: >-
  Requires network access to crumbless.app (or PUBLIC_APP_URL). Prefer Crumbless MCP
  when connected; otherwise the crumbless CLI (npm with Node 22+, standalone binary,
  or Bun source) after OAuth login.
metadata:
  author: crumblessai
  version: "1.0.0"
  homepage: https://crumbless.ai
  repository: https://github.com/crumblessai/crumbless-cli
  mcp: https://mcp.crumbless.ai/mcp
---

# Crumbless

Drive [Crumbless](https://crumbless.ai) — social media AI autopilot — through **MCP tools**
(preferred) or the **`crumbless` CLI**. Same OAuth identity. **No static API tokens.**

## Choose interface

| Situation | Action |
|-----------|--------|
| Crumbless MCP is connected | Call MCP tools (`list_brands`, `list_posts`, …) |
| MCP not available | Shell: `crumbless …` after `crumbless login` |
| Vague / multi-step ask | MCP `chat` or `crumbless ai <slug> --message "…" --pipe` |

Never invent REST endpoints or API keys.

## Auth (always OAuth)

1. **Local MCP / CLI:** shared session at `~/.config/crumbless/session.json`. MCP tool `login` opens the browser, or run `crumbless login`.
2. **Remote MCP** (`https://mcp.crumbless.ai/mcp`) — **not deployed yet**. Use local stdio
   via npm or Bun until hosting is verified, and do not send a Bearer token to an unverified
   host. When it is up: `Authorization: Bearer <access_token>` (same JWT the CLI stores),
   missing Bearer → 401.
3. Verify with `whoami` / `list_brands` or `crumbless brands`.

Setup details: [references/mcp.md](references/mcp.md).

## Operating rules

1. Start with `list_brands` (or `crumbless brands`) to learn **slugs**.
2. Pass `slug` on every brand-scoped call.
3. Post/article ids accept **short unambiguous prefixes** from list output — never guess if ambiguous.
4. Prefer specific tools (`approve_posts`, `edit_post`, …) over `chat` for precise edits.
5. Confirm before reject / delete / discard unless the user clearly asked.

## Quick workflows

**Approve pending posts** → `list_posts` (status pending) → optional `get_post` → `approve_posts`.

**Fix one carousel slide** → `get_post` → `regenerate_slide` (`index`, instruction; 0 = cover).

**Blog draft** → `generate_article` → optional `optimize_article` → `publish_article` when asked.

## References (load on demand)

- [references/mcp.md](references/mcp.md) — connect MCP (stdio / HTTP), Cursor config, auth
- [references/tools.md](references/tools.md) — full MCP tool catalog + CLI equivalents
- [references/cli.md](references/cli.md) — install CLI and common commands

## Install this skill

```bash
npx skills add crumblessai/crumbless-cli --skill crumbless
```

Or install the marketplace plugin (skill + remote MCP):

```bash
# Claude Code
/plugin marketplace add crumblessai/crumbless-cli
/plugin install crumbless@crumbless

# Codex
codex plugin marketplace add crumblessai/crumbless-cli
```

Or copy this folder into `.cursor/skills/crumbless/` / `~/.claude/skills/crumbless/`.  
Submit / packaging details: [`docs/plugins.md`](../../../../docs/plugins.md).
