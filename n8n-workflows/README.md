# n8n Workflow Import Instructions

## Workflows in this directory

| File | Purpose |
|---|---|
| `main_chatbot.json` | Core chatbot — handles web UI requests |
| `whatsapp_chatbot.json` | WhatsApp-specific — Meta Cloud API webhook |
| `knowledge_updater.json` | Daily KRA + Kenya Law monitor |

## How to import

1. Open your n8n instance (`https://your-domain.com` or `localhost:5678`).
2. Go to **Workflows → New → Import from file**.
3. Select the JSON file.
4. **Update all placeholder values** (see TODO comments in each node).
5. Add credentials via **Settings → Credentials** — never hardcode tokens.
6. Click **Save** then **Activate**.

## Required credentials (add in n8n Credential Manager)

| Credential name | Type | Used by |
|---|---|---|
| `Anthropic API` | Anthropic API | Intent detection, LLM response nodes (Claude claude-sonnet-4-20250514) |
| `Neo4j AuraDB` | HTTP Basic Auth | Neo4j HTTP nodes |
| `Meta WhatsApp Token` | HTTP Header Auth (`Authorization: Bearer TOKEN`) | WhatsApp send-reply node |

## Key environment variables (set in `.env`)

```
META_WA_TOKEN=EAAxxxxx
META_WA_PHONE_ID=1234567890
META_WA_VERIFY_TOKEN=your_secret
META_APP_SECRET=xxxxxx
ADMIN_PHONE_NUMBER=2547XXXXXXXX   # For knowledge_updater admin alerts
NEO4J_URI=neo4j+s://xxxx.databases.neo4j.io
```

## Webhook URLs (after deployment)

| Endpoint | Workflow |
|---|---|
| `POST https://your-domain.com/webhook/paye-chat` | Web UI → main_chatbot |
| `GET/POST https://your-domain.com/webhook/whatsapp` | Meta → whatsapp_chatbot |
