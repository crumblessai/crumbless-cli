# Quick Reference — Crumbless CLI

## Quick commands

```bash
# Overview
crumbless brands                              # List brands
crumbless dashboard <slug>                    # Full dashboard
crumbless status <slug>                       # Detailed status

# Content
crumbless content <slug>                      # All posts
crumbless content <slug> --status pending     # Pending only
crumbless approve <slug> --all                # Approve all

# Post (editing)
crumbless post <slug> <id>                    # Post details
crumbless post <slug> <id> edit --caption "..."  # Edit caption
crumbless post <slug> <id> approve            # Approve
crumbless post <slug> <id> reject             # Delete
crumbless post <slug> <id> publish            # Publish now
crumbless post <slug> <id> reschedule --scheduledFor "2026-06-20T10:00"

# Editorial plan
crumbless plan <slug>                         # View
crumbless plan <slug> propose                 # Generate first plan
crumbless plan <slug> approve                 # Approve proposal
crumbless plan <slug> discard                 # Discard proposal
crumbless plan <slug> revise --feedback "..." # Request revision
crumbless plan <slug> save-brief --week 0 --brief "..."
crumbless plan <slug> replan --week 0 --brief "..."

# Weekly plan
crumbless weekly-plan <slug>                  # View
crumbless weekly-plan <slug> plan --week 0    # Generate seeds
crumbless weekly-plan <slug> produce --week 0 # Produce posts

# GTM
crumbless gtm <slug>                          # GTM Roadmap

# Voice
crumbless voice <slug>                        # Voice rules

# AI Chat
crumbless ai <slug> --message "..."           # Chat with the AI
echo "..." | crumbless ai <slug>             # Pipe mode

# Analytics
crumbless analytics <slug>                    # Analytics
crumbless calendar <slug>                     # Calendar
crumbless calendar <slug> --month 2026-07     # Specific month

# Studio
crumbless studio <slug>                       # Show everything
crumbless studio <slug> kit-update --about "..."
crumbless studio <slug> colors --colors "#hex,#hex"
crumbless studio <slug> add-note --text "..."
crumbless studio <slug> people-add --name "..."
crumbless studio <slug> people-generate --name "..." --gender female
crumbless studio <slug> add-competitor --name "..."
crumbless studio <slug> research              # AI research
crumbless studio <slug> sync-history          # Sync social

# Web / SEO / GEO
crumbless seo <slug>                          # Grade, initiatives, audit
crumbless seo <slug> run|plan|more            # Audit / plan / more initiatives
crumbless seo <slug> asset|article --id <id>  # Generate from an initiative
crumbless geo <slug>                          # Share of voice, citations
crumbless geo <slug> run|fix                  # Audit / generate fixes
crumbless keywords <slug> [refresh]           # Keyword strategy
crumbless web <slug> [--status draft]         # Blog articles
crumbless web <slug> generate --topic "..."   # New article
crumbless web <slug> optimize|publish --id <id>
crumbless ads <slug>                          # Campaigns + paid metrics
crumbless ads <slug> --propose                # Boost proposals from top posts
crumbless ads <slug> --approve <id> [--budget N]
crumbless ads <slug> --pause <id>             # Pause campaign (all creatives)
crumbless ads <slug> --resume <id>            # Resume campaign
crumbless ads <slug> --pause <id> --ad <adId> # Pause ONE creative (A/B)
crumbless ads <slug> --resume <id> --ad <adId>
crumbless ads <slug> --duplicate <id>          # Paused copy → new proposal
crumbless ads <slug> --delete <id>             # Delete on the platform (history kept)
crumbless ads <slug> --create --name "..." --headline "..." [--platform metaads|googleads]
```

## Post status

| Status | Color | Meaning |
|--------|--------|-------------|
| `pending_user` | 🟡 Yellow | Awaiting approval |
| `approved` | 🔵 Blue | Approved, awaiting scheduling |
| `scheduled` | 🟢 Green | Scheduled for publishing |
| `published` | 🟢 Green | Published |
| `failed` | 🔴 Red | Publishing failed |

## Pipeline autopilot

```
● Research ─ ◉ Strategy ─ ○ Generation ─ ○ Publishing ─ ○ Analysis
```

- `●` Completed
- `◉` Current stage
- `○` Upcoming

## Completeness score

| Score | Level |
|-------|-------|
| 80-100% | Excellent |
| 50-79% | Good |
| 0-49% | Incomplete |
