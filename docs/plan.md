# Editorial Plan — Complete Guide

The editorial plan is the core of the content strategy. It defines what to publish, when, where and in what tone.

## Overview

The editorial plan has 3 levels:

```
Strategy (editorial plan)
  └── Weekly plan (seeds)
       └── Content (posts)
```

**Strategy** → defines voice, cadence, platform mix, 4 weeks with themes
**Weekly plan** → generates seeds (rows) for each week
**Content** → produces the seeds into real posts

## View the plan

```bash
crumbless plan my-brand
```

Shows:
- Proposed plan (if any) with the suggested changes
- Cadence (3/week, 5/week, daily)
- Current week
- Voice (mood, tone, goal)
- Platform mix with percentages
- Full strategy
- 4 weeks with theme, focus, content mix, rationale, brief

## Full lifecycle

### 1. Generate the first plan

For brands with no active plan:

```bash
crumbless plan my-brand propose
```

The AI analyzes the brand kit, products, post history and competitors to generate a 4-week plan.

### 2. View and evaluate

```bash
crumbless plan my-brand
```

If there is a proposed plan, it shows:
- The suggested changes (`changes_summary`)
- The original feedback (if it was a revision)
- A preview of the full plan

### 3. Approve or discard

```bash
# Approve — the plan becomes active
crumbless plan my-brand approve

# Discard — the plan is rejected
crumbless plan my-brand discard
```

### 4. Request a revision

If you want to change the plan without rewriting it from scratch:

```bash
crumbless plan my-brand revise --feedback "I want more behind-the-scenes and less promotional content"
```

The AI produces a new proposed plan with the changes. Then you approve or discard it.

You can also use the AI chat for more natural feedback:

```bash
crumbless ai my-brand --message "I want more focus on Instagram and less on TikTok"
crumbless ai my-brand --message "Increase the frequency to 5 posts a week"
crumbless ai my-brand --message "Add LinkedIn to the platform mix"
```

### 5. Save a brief for a week

Each week can have a user brief that guides content generation:

```bash
crumbless plan my-brand save-brief --week 0 --brief "Show the brand's creative process"
crumbless plan my-brand save-brief --week 1 --brief "Focus on new products"
crumbless plan my-brand save-brief --week 2 --brief "Behind the scenes and the team"
crumbless plan my-brand save-brief --week 3 --brief "User generated content and testimonials"
```

The brief is saved without regenerating anything.

### 6. Regenerate a week

To regenerate a specific week with a new brief:

```bash
crumbless plan my-brand replan --week 0 --brief "Behind the scenes of the brand"
```

The AI rebuilds only that week and leaves the other 3 unchanged.

### 7. Edit inline via the AI

```bash
# Change a week's theme
crumbless ai my-brand --message "Change the theme of week 2 to 'behind the scenes'"

# Change voice
crumbless ai my-brand --message "Change the tone to friendly and casual"

# Change cadence
crumbless ai my-brand --message "Increase the frequency to 5 posts a week"

# Change platform mix
crumbless ai my-brand --message "Give Instagram more weight (60%) and TikTok less (40%)"
```

## Weekly Plan (Seeds)

Once the editorial plan is active, each week has "seeds" — rows that define what to publish.

### View the seeds

```bash
crumbless weekly-plan my-brand
crumbless weekly-plan my-brand --week 2
```

Shows:
- Week navigator (W1, W2, W3, W4 with theme)
- Current week with theme
- Already generated posts with status
- Pending seeds with platform, format, pillar, angle
- Monthly quota

### Generate seeds for a week

```bash
crumbless weekly-plan my-brand plan --week 0
```

The AI generates the rows (seeds) for the week, based on:
- Editorial plan (theme, focus, content mix)
- GTM phase (platform weights)
- The brand's products and people
- User brief (if any)

### Produce seeds into posts

```bash
# Produce all seeds
crumbless weekly-plan my-brand produce --week 0

# Produce a single seed via the AI
crumbless ai my-brand --message "Produce only the first seed of the week"
```

Each seed becomes a real post with caption, image and scheduling.

### Edit seeds via the AI

```bash
# Change a seed's platform
crumbless ai my-brand --message "Change the first seed from Instagram to TikTok"

# Change format
crumbless ai my-brand --message "Change the second seed's format from post to carousel"

# Add a seed
crumbless ai my-brand --message "Add a reel for Friday at 6pm"

# Remove a seed
crumbless ai my-brand --message "Remove the weekend seed"
```

## Plan structure

Each editorial plan contains:

| Field | Description |
|-------|-------------|
| `strategy` | Strategy statement (2-4 sentences) |
| `voice` | `{ mood, tone, goal, personality }` |
| `cadence` | `3/week`, `5/week`, `daily` |
| `platform_mix` | `[{ platform, share, role }]` |
| `gtm` | Go-to-market section (stage, summary, platform_recs, plays) |
| `weeks` | 4 weeks with theme, focus, content_mix, rationale, brief |

Each week:

| Field | Description |
|-------|-------------|
| `theme` | Week theme |
| `focus` | Specific focus |
| `content_mix` | `[{ type, count }]` — e.g. 2 posts, 2 reels, 1 carousel |
| `rationale` | Why it was chosen |
| `brief` | User brief (optional) |
| `status` | `upcoming`, `planned`, `done` |

## Plan states

| State | Meaning |
|-------|---------|
| `proposed` | Awaiting approval |
| `active` | Current plan |
| `superseded` | Replaced by a newer plan |
| `rejected` | Discarded |

## History

Every replaced plan is kept. You can see the history with:

```bash
crumbless ai my-brand --message "Show me the editorial plan history"
```

## Combining with other commands

```bash
# 1. Set up the brand
crumbless studio my-brand kit-update --about "..." --audience "..."
crumbless studio my-brand add-note --text "Our audience prefers short videos"

# 2. Define the strategy
crumbless plan my-brand propose
crumbless plan my-brand approve

# 3. Generate the content
crumbless weekly-plan my-brand plan --week 0
crumbless weekly-plan my-brand produce --week 0

# 4. Review and approve
crumbless content my-brand --status pending_user
crumbless approve my-brand --all

# 5. Analyze the results
crumbless analytics my-brand
```
