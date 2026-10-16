# Post — Editing Guide

The `post` command manages single posts: edit, approve, publish, reschedule, delete.

## View a post

```bash
crumbless post my-brand <post-id>
```

Shows all post details: platform, status, caption, pillar, format, slot, product.

## Edit a post

### Caption

```bash
crumbless post my-brand <post-id> edit --caption "New caption text"
```

### Image prompt

```bash
crumbless post my-brand <post-id> edit --imagePrompt "A craft coffee on a light background"
```

### Platforms

```bash
crumbless post my-brand <post-id> edit --platforms "instagram,facebook"
```

### Content type

```bash
crumbless post my-brand <post-id> edit --contentType carousel
```

### Date/time

```bash
crumbless post my-brand <post-id> edit --slot "2026-06-20T10:00"
```

### Associated product

```bash
crumbless post my-brand <post-id> edit --product "Pizza Margherita"
```

### Multiple changes

```bash
crumbless post my-brand <post-id> edit \
  --caption "New text" \
  --platforms "instagram" \
  --slot "2026-06-20T10:00"
```

## Approve a post

```bash
crumbless post my-brand <post-id> approve
```

Approves the post and schedules it for publishing through Zernio.

## Publish immediately

```bash
crumbless post my-brand <post-id> publish
```

Publishes the post right away, regardless of its schedule.

## Reschedule

```bash
crumbless post my-brand <post-id> reschedule --scheduledFor "2026-06-20T10:00"
```

Cancels the existing schedule and schedules the post for the new date.

## Delete a post

```bash
crumbless post my-brand <post-id> reject
```

Deletes the post. Works only for posts with status `pending_user`.

## Using the AI

All of these operations can also be done through the `ai` command:

```bash
# Edit caption
crumbless ai my-brand --message "Rewrite the caption of post <id> to be shorter"

# Approve
crumbless ai my-brand --message "Approve post <id>"

# Reschedule
crumbless ai my-brand --message "Move post <id> to tomorrow at 10"
```

## Post ID

Get the post ID from:
- `crumbless content my-brand` — lists all posts with their IDs
- `crumbless ai my-brand --message "What are the latest posts?"` — the AI lists them
- Web dashboard — click a post to see its ID
