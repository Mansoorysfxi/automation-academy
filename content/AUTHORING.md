# Module Authoring Guide

Every module is a 5–10 minute lesson. The site reads `content/curriculum.json` for each module's title, goal, duration and device, then renders the module's Markdown file.

## Files
- Path: `content/modules/<id with dots replaced by dashes>.md`, e.g. module `1.4.2` → `content/modules/1-4-2.md`
- When a module is written, set `"ready": true` on it in `curriculum.json`.
- Run `node tools/check.mjs` to validate every module and quiz.

## Structure (use exactly these headings)
```
## Learn
(the idea, explained plainly with a concrete business example)

## Do
(the hands-on task: numbered steps in n8n for laptop modules; a think/write exercise for phone modules)

> **Agency angle:** one or two sentences tying this to winning or serving clients.

## Check
```quiz
[ ...2–3 questions... ]
```
```
- **Don't** repeat the module title or goal. The site already shows them at the top.
- Use `###` for sub-sections inside Learn/Do if needed. Never use `#` or extra `##` headings.
- The **Agency angle** callout is optional but encouraged. Put it after Do, before Check.

## Length
- 5-minute modules: **200–400 words** (not counting the quiz).
- 10-minute modules: **350–650 words**. Hands-on steps take time, so keep the reading short.
- If a topic doesn't fit, cut it. Don't cram.

## Voice
- The reader understands the concepts (JSON, APIs, webhooks, RAG, agents) and has done some freelancing, but has **never built anything in n8n**. They have basic coding knowledge.
- Second person ("you"), plain English, short sentences and paragraphs, and **no filler** ("In this module we will...").
- Use concrete examples from small businesses in the US, UK, or EU: clinics, real-estate agencies, e-commerce stores, law firms, marketing agencies, home services.
- Use tables for comparisons and code blocks for expressions, JSON, and commands.
- Use emoji only in callouts, if at all.

## Callouts
Callouts are blockquotes that start with a bold label. The site styles these four:
- `> **Tip:** ...`
- `> **Watch out:** ...`
- `> **Agency angle:** ...`
- `> **Remember:** ...`

## Quiz format
A fenced code block with language `quiz`, containing a **valid JSON array** (double quotes, no trailing commas):
```quiz
[
  {
    "q": "Question text?",
    "options": ["Option A", "Option B", "Option C"],
    "answer": 1,
    "explain": "Why B is right (and why the tempting wrong answer is wrong)."
  }
]
```
- `answer` is the **0-based index** of the correct option.
- Use 3–4 options. **Vary the position of the correct answer** across questions.
- Test understanding or application rather than trivia. Make wrong options plausible. Don't use "all of the above".
- Backticks are fine inside quiz strings. Escape any double quotes inside strings as `\"`.

## n8n accuracy rules
- The learner runs **self-hosted n8n in Docker** at `http://localhost:5678`.
- n8n's UI labels change between versions. When unsure of an exact label, describe it generically (e.g. "the **Execute workflow** button at the bottom of the canvas") and don't invent menu paths.
  - The run buttons are called **Execute workflow** / **Execute step** in current versions (older versions say "Test workflow" / "Test step").
  - Turning a workflow on for real is **activating** it (newer versions may call this **Publish**). Mention both the first time it comes up in a module.
- Node names to use: Manual Trigger, Schedule Trigger, Edit Fields (Set), HTTP Request, Webhook, Respond to Webhook, If, Switch, Filter, Remove Duplicates, Merge, Loop Over Items, Wait, Execute Workflow (with the "When Executed by Another Workflow" trigger), Error Trigger, n8n Form Trigger, Code, Google Sheets, Gmail, Telegram.
- Expressions: `{{ $json.field }}`, `{{ $('Node Name').item.json.field }}`, `{{ $now }}`, `{{ $today }}` (Luxon DateTime, e.g. `$now.toFormat('yyyy-MM-dd')`).
- Webhooks: the **test URL** (`/webhook-test/...`) only works while the editor is listening; the **production URL** (`/webhook/...`) only works once the workflow is active.
- Practice APIs: `https://jsonplaceholder.typicode.com` (fake users/posts, accepts POST) and `https://httpbin.org` (echoes back what you send).
- On Windows the learner has **Git Bash**, so `curl` works there. In PowerShell, use `curl.exe`.
- Never state product prices as facts. Say "check current pricing".
