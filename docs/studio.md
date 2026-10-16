# Studio — Complete Guide

The Studio is the brand's knowledge base. It holds all the information the AI uses to generate content.

## View the Studio

```bash
bun run cli.ts studio my-brand
```

Shows:
- Completeness score (0-100%)
- Brand kit (category, about, audience)
- Products
- People (real and AI)
- Competitors
- Knowledge (notes, documents, images)

## Brand Kit

The brand kit holds the brand's core information.

### Update the brand kit

```bash
bun run cli.ts studio my-brand kit-update \
  --about "We are an Italian restaurant specializing in fusion cuisine" \
  --category "Restaurant" \
  --audience "Young professionals aged 25-35, food enthusiasts" \
  --style "Minimalist and modern" \
  --language en
```

All parameters are optional — you can update only the fields you want:

```bash
# Update only the language
bun run cli.ts studio my-brand kit-update --language en

# Update only the audience
bun run cli.ts studio my-brand kit-update --audience "Families with children"
```

### Set brand colors

```bash
bun run cli.ts studio my-brand colors --colors "#7c5cff,#ffffff,#1a1a1a"
```

- Maximum 8 colors
- Hex format: `#rgb` or `#rrggbb`
- Comma-separated

## People

People can be real or AI-generated.

### Add a real person

```bash
bun run cli.ts studio my-brand people-add \
  --name "Marco Rossi" \
  --role "CEO" \
  --description "Company founder, passionate about innovation"
```

### Generate an AI person

```bash
bun run cli.ts studio my-brand people-generate \
  --name "Sofia" \
  --role "Fitness influencer" \
  --gender female \
  --ageRange 26-35 \
  --ethnicity "Mediterranean" \
  --vibe professional \
  --description "Personal trainer with a passion for wellness"
```

Parameters for AI generation:
- `--gender`: `female`, `male`, `non-binary` (optional)
- `--ageRange`: `18-25`, `26-35`, `36-50`, `50+` (optional)
- `--vibe`: `professional`, `casual`, `luxury`, `sporty`, `creative`, `natural` (optional)
- `--ethnicity`: any string (optional)

### Delete a person

```bash
bun run cli.ts studio my-brand people-delete --id <uuid>
```

Get the ID from the studio view (`studio my-brand` shows truncated IDs).

## Knowledge

The knowledge base holds notes, documents and images the AI uses as context.

### Add a note

```bash
bun run cli.ts studio my-brand add-note \
  --title "Tone of voice" \
  --text "We are friendly but professional. We avoid overly formal language. We use emoji sparingly."
```

### Add a note (no title)

```bash
bun run cli.ts studio my-brand add-note --text "Our main product is the gourmet pizza."
```

The default title is "Note".

### Delete a document

```bash
bun run cli.ts studio my-brand delete-doc --id <uuid>
```

## Competitors

### Add a competitor manually

```bash
bun run cli.ts studio my-brand add-competitor \
  --name "RivalCo" \
  --website "rivalco.com" \
  --compKind direct \
  --rationale "Competes in our same market segment"
```

- `--compKind`: `direct` (default) or `indirect`
- `--website`: optional, normalized with `https://`
- `--rationale`: optional

### Research competitors with the AI

```bash
bun run cli.ts studio my-brand research
```

The AI:
1. Analyzes the brand (name, category, products, audience)
2. Searches for competitors online
3. Deduplicates against existing ones
4. Adds the new ones with `source: ai`

### Delete a competitor

```bash
bun run cli.ts studio my-brand delete-competitor --id <uuid>
```

## Post History Sync

Syncs published posts from the connected social accounts:

```bash
bun run cli.ts studio my-brand sync-history
```

- Fetches posts from Instagram, TikTok, Facebook, etc.
- Updates the `social_post_history` table
- Rebuilds the brand context

## Completeness Score

The completeness score shows how complete the brand kit is:

| Score | Meaning |
|-------|---------|
| 80-100% | Excellent — the AI has all the data it needs |
| 50-79% | Good — some details are missing |
| 0-49% | Incomplete — add more information |

The score is computed from 8 factors:
1. Products (3+ = full)
2. Post history (synced)
3. Voice/Tone (defined)
4. About (present)
5. Audience (present)
6. Logo (present)
7. Colors (present)
8. Knowledge (documents)
