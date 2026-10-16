# AI Chat — Guide

The `ai` command lets you chat with the Crumbless AI straight from the CLI. It can do everything the chatbot in the web dashboard does.

## Basic usage

```bash
crumbless ai my-brand --message "Your message"
```

## Examples by category

### Analysis

```bash
# Analyze posts
crumbless ai my-brand --message "Analyze my last 10 posts and tell me which perform best"

# Competitor benchmark
crumbless ai my-brand --message "Compare my strategy with my competitors"

# Suggestions
crumbless ai my-brand --message "What can I improve in my content strategy?"
```

### Brand changes

```bash
# Brand kit
crumbless ai my-brand --message "Change the brand description to 'Italian fusion restaurant'"
crumbless ai my-brand --message "Update the target audience to 'young professionals 25-35'"

# Colors
crumbless ai my-brand --message "Set the brand colors to #7c5cff and #ffffff"

# Voice
crumbless ai my-brand --message "Change the tone to friendly and professional"
crumbless ai my-brand --message "Add 'expensive' to the banned words"
```

### Content changes

```bash
# Caption
crumbless ai my-brand --message "Rewrite the last post's caption to be shorter"
crumbless ai my-brand --message "Make the caption more emotional"

# Approval
crumbless ai my-brand --message "Approve all pending posts"
crumbless ai my-brand --message "Approve the post with caption '...'"

# Scheduling
crumbless ai my-brand --message "Move the next post to Monday at 10"
crumbless ai my-brand --message "Publish the most recent post now"
```

### Strategy

```bash
# Editorial plan
crumbless ai my-brand --message "Change the theme of week 2 to 'behind the scenes'"
crumbless ai my-brand --message "Increase the frequency to 5 posts a week"
crumbless ai my-brand --message "Add LinkedIn to the platform mix"

# GTM
crumbless ai my-brand --message "Change the GTM objective to 'grow online sales'"
crumbless ai my-brand --message "Update the KPIs of the current phase"
```

### Studio

```bash
# Competitors
crumbless ai my-brand --message "Add Notion and Asana as competitors"
crumbless ai my-brand --message "Research new competitors"

# Products
crumbless ai my-brand --message "Update the price of the Margherita Pizza to €14"

# People
crumbless ai my-brand --message "Add Marco as the brand's CEO"

# Knowledge
crumbless ai my-brand --message "Add a note: our audience prefers short videos"
```

## Pipe mode (for AI agents)

When you use the CLI from an AI agent or in a pipeline, use `--pipe` for raw output:

```bash
# Input from a pipe
echo "Analyze my posts" | crumbless ai my-brand --pipe

# Raw output (no formatting)
crumbless ai my-brand --message "Summarize the brand" --pipe

# In a script
response=$(crumbless ai my-brand --message "What are the KPIs?" --pipe)
echo "$response"
```

## How it works

1. The CLI sends the message to `POST /app/{slug}/chat`
2. The backend builds the system prompt with all the brand's data
3. The AI (Gemini 3.5 Flash) replies using its tools (read/write)
4. The reply is streamed back to the CLI
5. If the AI performs an action (e.g. edits a post), the data is updated in the DB

## Limits

- Async operations (competitor research, social sync, AI person generation) take longer and may not finish in a single call
- For complex operations, use the dedicated CLI commands (`crumbless studio`, `crumbless post`, etc.)
- The AI has read/write access to all of the brand's data

## Tips

- Be specific in your messages for better results
- You can refer to posts, products and people by name
- The AI remembers the conversation context (last 50 messages)
- Use `crumbless ai my-brand --message "help"` to see what it can do
