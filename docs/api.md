# API Reference

All endpoints live under `/api/v1/` and require Bearer token authentication.

## Authentication

```
Authorization: Bearer <jwt_token>
```

The token is obtained through the CLI's OAuth flow. It is stored in `~/.config/crumbless/session.json` and refreshed automatically.

## Brand

### GET /api/v1/brands

List all of the user's brands.

**Response:**
```json
[
  {
    "id": "uuid",
    "name": "My Brand",
    "slug": "my-brand",
    "plan": "pro",
    "status": "active",
    "autopilot_enabled": true,
    "autopilot_failure_count": 0,
    "last_autopilot_run_at": "2026-06-19T10:00:00Z",
    "timezone": "Europe/Rome",
    "pendingCount": 3
  }
]
```

### GET /api/v1/brands/:slug

Full details of a brand.

**Response:**
```json
{
  "brand": { ... },
  "pendingCount": 3,
  "runs": [{ "status": "completed", "posts_created": 5, "created_at": "...", "error": null }],
  "plan": { "id": "...", "status": "active", "cadence": "5/week", "weeks": [...] },
  "productCount": 12,
  "accountCount": 3,
  "scheduledCount": 8,
  "publishedCount": 45,
  "hasGtm": true,
  "hasContentPlans": true,
  "hasHistory": true,
  "kit": { "about": "...", "brand_colors": ["#fff"] },
  "logoUrl": "https://..."
}
```

## Posts

### GET /api/v1/brands/:slug/posts

List posts with an optional filter.

**Query params:**
- `status` (optional): `pending_user`, `approved`, `scheduled`, `published`, `failed`

**Response:**
```json
[
  {
    "id": "uuid",
    "brand_id": "uuid",
    "platform": "instagram",
    "caption": "...",
    "status": "pending_user",
    "slot": "2026-06-20T10:00:00Z",
    "scheduled_for": "2026-06-20T10:00:00Z",
    "pillar": "educational",
    "format": "carousel",
    "product_name": "Pizza Margherita",
    "created_at": "2026-06-19T08:00:00Z"
  }
]
```

### POST /api/v1/brands/:slug/posts/:id/approve

Approve and publish a single post.

**Response:**
```json
{ "ok": true, "status": "published" }
```

### POST /api/v1/brands/:slug/posts/approve-all

Approve all pending posts.

**Response:**
```json
{
  "results": [
    { "id": "uuid", "ok": true },
    { "id": "uuid", "ok": false, "error": "..." }
  ]
}
```

## Strategy

### GET /api/v1/brands/:slug/editorial-plan

Active and proposed editorial plan.

### GET /api/v1/brands/:slug/weekly-plan

Weekly plan with seeds and quota.

### GET /api/v1/brands/:slug/gtm

GTM Roadmap with phases and KPIs.

### GET /api/v1/brands/:slug/voice

Voice framework and per-platform rules.

## Analytics

### GET /api/v1/brands/:slug/analytics

Full analytics.

### GET /api/v1/brands/:slug/calendar?month=YYYY-MM

Monthly calendar.

## Studio

### GET /api/v1/brands/:slug/studio

Full Studio (brand kit, products, people, competitors, documents).

### PUT /api/v1/brands/:slug/studio/kit

Update the brand kit.

**Body:**
```json
{
  "about": "...",
  "category": "...",
  "target_audience": "...",
  "brand_style": "...",
  "language": "en"
}
```

### PUT /api/v1/brands/:slug/studio/colors

Set brand colors.

**Body:**
```json
{ "colors": ["#7c5cff", "#ffffff"] }
```

### POST /api/v1/brands/:slug/studio/people

Create a person (real or AI).

**Body (real person):** `consent: true` is required — it is the caller's attestation, without
which the person is not created (`400`).
```json
{
  "name": "Marco",
  "role": "CEO",
  "description": "...",
  "kind": "real",
  "consent": true
}
```

**Body (AI person):**
```json
{
  "name": "Sofia",
  "role": "Influencer",
  "kind": "ai",
  "gender": "female",
  "ageRange": "26-35",
  "vibe": "professional"
}
```

### DELETE /api/v1/brands/:slug/studio/people/:id

Delete a person.

### POST /api/v1/brands/:slug/studio/documents

Add a note or document.

**Body:**
```json
{
  "title": "Tone of voice",
  "content_text": "We are friendly...",
  "kind": "note"
}
```

### DELETE /api/v1/brands/:slug/studio/documents/:id

Delete a document.

### POST /api/v1/brands/:slug/studio/competitors

Add a competitor.

**Body:**
```json
{
  "name": "RivalCo",
  "website": "rivalco.com",
  "kind": "direct",
  "rationale": "Competes in our industry"
}
```

### PUT /api/v1/brands/:slug/studio/competitors/:id

Edit a competitor.

### DELETE /api/v1/brands/:slug/studio/competitors/:id

Delete a competitor.

### POST /api/v1/brands/:slug/studio/competitors/research

Research competitors with AI.

**Response:**
```json
{ "ok": true, "found": 5, "added": 3 }
```

### POST /api/v1/brands/:slug/studio/history/sync

Sync post history from social accounts.

**Response:**
```json
{ "synced": 24 }
```

## Posts (editing)

### PUT /api/v1/brands/:slug/posts/:id

Edit a post.

**Body:**
```json
{
  "caption": "New text",
  "image_prompt": "A craft coffee",
  "platforms": ["instagram", "facebook"],
  "content_type": "carousel",
  "slot": "2026-06-20T10:00:00Z",
  "product_name": "Pizza Margherita"
}
```

### DELETE /api/v1/brands/:slug/posts/:id

Delete a post (only status `pending_user`).

### POST /api/v1/brands/:slug/posts/:id/reschedule

Reschedule a post.

**Body:**
```json
{ "scheduled_for": "2026-06-20T10:00:00Z" }
```

### POST /api/v1/brands/:slug/posts/:id/publish

Publish a post immediately.

## Strategy

### POST /api/v1/brands/:slug/editorial-plan/update

Edit the editorial plan.

**Body:**
```json
{
  "voice": { "mood": "friendly", "tone": "casual" },
  "cadence": "5/week",
  "platform_mix": { "instagram": 0.6, "tiktok": 0.4 },
  "week_index": 0,
  "week_theme": "Behind the scenes",
  "week_brief": "Show the creative process"
}
```

### POST /api/v1/brands/:slug/gtm/update

Edit the GTM plan.

**Body:**
```json
{
  "objective": "Increase brand awareness",
  "phase_index": 0,
  "phase_name": "Launch",
  "phase_objective": "Reach 1000 followers",
  "platform_weights": { "instagram": 0.7, "tiktok": 0.3 },
  "pillars": ["educational", "behind-the-scenes"]
}
```

### POST /api/v1/brands/:slug/voice/update

Edit the voice framework.

**Body:**
```json
{
  "mood": "energetic",
  "tone": "friendly",
  "register": 40,
  "emotion": "enthusiastic",
  "character": "friendly",
  "syntax": "short",
  "platform_instructions": { "instagram": "Use emoji sparingly" },
  "avoid": ["expensive", "cheap"]
}
```

## Products

### PUT /api/v1/brands/:slug/products/:id

Edit a product.

**Body:**
```json
{
  "title": "Pizza Gourmet",
  "description": "Our signature pizza",
  "pricing": "€12",
  "featured": true
}
```

### DELETE /api/v1/brands/:slug/products/:id

Delete a product.

## People

### PUT /api/v1/brands/:slug/people/:id

Edit a person.

**Body:**
```json
{
  "name": "Marco Rossi",
  "role": "CEO",
  "description": "Founder",
  "attributes": { "gender": "male", "ageRange": "36-50" }
}
```

## Errors

All endpoints return errors in this format:

```json
{ "error": "Error message" }
```

HTTP codes:
- `401` — Missing or invalid token
- `404` — Brand or resource not found
- `500` — Internal server error
