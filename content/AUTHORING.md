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

## Course context for Phases 2–5

### What the learner has built by the end of Phase 1
- n8n in Docker at `localhost:5678` (PowerShell for Docker commands), with the time zone set.
- Practice workflows: `Sandbox`, `Heartbeat`, `Clean Contact`, `API Practice`, `Auth Practice`, `Lead to CRM`, `Lead Intake` (webhook), `Order Approvals`, `Ticket Router` (Switch), sub-workflows, and an **error workflow** (Error Trigger → formatted alert → Telegram).
- **Build 1, Harbor Home Cleaning** (Boston; owner **Dana**): n8n Form Trigger (Full name, Email, Phone, Service = Regular / Deep / Move-out cleaning, Message) → clean the data → Google Sheets "Leads" (Timestamp, Name, Email, Phone, Service, Message, Status) → Gmail confirmation → Telegram alert to Dana (Parse Mode HTML) → "Log" sheet. It has retries, an email check, and the error workflow attached.
- Credentials already set up: Google OAuth (Sheets, Drive, Gmail; it's a Testing-mode app, so the sign-in expires after 7 days and needs reconnecting), and a Telegram bot plus chat ID.
- Comfortable with: expressions, Edit Fields, HTTP Request, webhooks + curl, If / Switch / Filter / Merge / Loop Over Items / Wait, pinning data, the Executions list, and a little Code node (used only to create sample data).

### Fictional clients (reuse these; don't invent new ones for builds)
| Build | Client | Contact |
|---|---|---|
| 1 & 2 | Harbor Home Cleaning, Boston, USA | Dana (owner) |
| 3 | Northgate Lettings, a lettings & property management agency in London, UK | Priya (property manager) |
| 4 | Clearpath Bookkeeping, Austin, Texas, USA. Publishes a weekly blog. | Marcus (founder) |
| 5 | Riverside Physio, a physiotherapy clinic in Manchester, UK | Tom (practice manager) |
| 6 | Elm Street Barbers, Chicago, USA | Luis (owner) |

### AI defaults
- The default provider is **Claude** (Anthropic), via the **Anthropic Chat Model** sub-node and an Anthropic API key from the **Claude Console** (platform.claude.com). Mention OpenAI or Gemini as alternatives where useful. n8n works with many providers, and the skills transfer.
- Current Claude models (at the time of writing, December 2026; prices per 1M tokens, input/output; always add "check current pricing"):
  - **Claude Haiku 5.5** (`claude-haiku-5-5`): fastest and cheapest (~$0.10 / $0.50). Use it for classification, extraction, and high volume.
  - **Claude Sonnet 5.5** (`claude-sonnet-5-5`): a balanced everyday workhorse (~$2 / $10). Use it for writing, replies, and most agents.
  - **Claude Opus 5.5** (`claude-opus-5-5`): very capable (~$4 / $20). Use it for hard reasoning and complex agents.
  - **Claude Fable 5.2**: Anthropic's most capable model, at premium prices. Rarely needed for automations.
  - Output tokens cost about 5× input tokens. Every current model has a very large context window (up to 1M tokens).
  - Model names in n8n's dropdown may look slightly different, so tell learners to pick the matching name from the list.
- **Temperature:** the newest Claude models **don't accept temperature/top_p settings** (the API rejects them). Consistency comes from clear instructions, examples, and structured output. If an n8n node offers a sampling option and the call errors, leave it unset. Older or other providers' models still use temperature; set it low for classification.
- **Structured output:** the Claude API supports native structured outputs (responses constrained to a JSON schema). In n8n, teach the **Structured Output Parser** (from a JSON example or a JSON schema), the **Auto-fixing Output Parser**, and the ready-made **Text Classifier** and **Information Extractor** nodes.
- **Cost levers:** a smaller model, shorter inputs (strip signatures and quoted threads), capped output length, **prompt caching** (a repeated long prompt prefix is billed much more cheaply on later calls), and **batch processing** (about 50% off for non-urgent jobs, via the API).
- **Embeddings:** Anthropic doesn't offer an embeddings model, so for RAG use OpenAI or Google Gemini embeddings in n8n.
- n8n AI node names (labels vary by version, so hedge when unsure): Basic LLM Chain, AI Agent, Anthropic Chat Model, OpenAI Chat Model, Structured Output Parser, Auto-fixing Output Parser, Text Classifier, Information Extractor, Summarization Chain, Simple Memory, Chat Trigger ("When chat message received"), Simple Vector Store (in-memory, for learning), Supabase Vector Store, Default Data Loader, Recursive Character Text Splitter, Embeddings OpenAI / Embeddings Google Gemini, Calculator, HTTP Request Tool, Call n8n Workflow Tool, and `$fromAI()` for letting the model fill tool parameters. Human approval uses the "Send and Wait for Response" operation found in several messaging nodes in recent versions, or a Wait node resumed by a webhook.
- **AI agents must be told today's date.** Put `{{ $now }}` (with the time zone) in the system message.

### Practical constraints
- `localhost` can't be reached from the internet. Anything that has to call **in** (a chat widget on a public site, voice platforms, Telegram Trigger, client webhooks) needs a tunnel (ngrok or a Cloudflare quick tunnel, with n8n's `WEBHOOK_URL` set) or a hosted n8n (module 3.6.1).
- For Gmail practice, avoid touching the learner's real inbox. Use **plus addressing** (`yourname+northgate@gmail.com`) and filter on it.
- The learner already has a Supabase account, which hosts this course. For vector-store practice, tell them to create a **separate** free project.

### Business modules (Phases 4–5)
- Legal, tax, and compliance (contracts, GDPR/PECR, CAN-SPAM, call recording, payments) vary by country. Explain the principles, say "not legal advice; check the rules where you and your client are", and never present one country's rule as universal.
- Example prices for **agency services** are fine as clearly labeled illustrative ranges. Never encourage faking results, testimonials, or case studies. "Concept builds" must be labeled honestly.
- The learner targets **US/UK/EU clients**, works remotely, and has some freelancing experience. Their own country is unknown, so keep payment and tax advice general.
