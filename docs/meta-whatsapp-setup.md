# Meta WhatsApp Cloud API — Setup Guide
## AI PAYE Chatbot (Milestone 8)

---

## Overview

This guide walks through the complete Meta WhatsApp Cloud API setup. Complete every step before activating the `whatsapp_chatbot.json` workflow in n8n.

---

## Step 1: Create a Meta Developer Account and App

1. Go to [developers.facebook.com](https://developers.facebook.com) and log in with a Facebook account linked to your business.
2. Click **My Apps → Create App**.
3. Select **Business** as the app type. Click **Next**.
4. Enter an app name (e.g. `AI PAYE Chatbot`) and a contact email.
5. Click **Create App**.

---

## Step 2: Add the WhatsApp Product

1. On the App Dashboard, scroll to **Add Products to Your App**.
2. Find **WhatsApp** and click **Set Up**.
3. Select or create a **WhatsApp Business Account (WABA)**.

---

## Step 3: Record Your Credentials

From **WhatsApp → API Setup**, note the following — you need all four in your `.env`:

| `.env` variable | Where to find it | Notes |
|---|---|---|
| `META_WA_PHONE_ID` | "Phone Number ID" field | Shown on API Setup page |
| `META_WA_TOKEN` | "Temporary access token" | Valid 24h — replace with System User token for prod |
| `META_WA_VERIFY_TOKEN` | **You choose this** | Any string — must match what you put in Meta webhook config |
| `META_APP_SECRET` | App Settings → Basic → App Secret | Click "Show" to reveal |

---

## Step 4: Register the Webhook

1. Go to **WhatsApp → Configuration → Webhook**.
2. Click **Edit**.
3. Set:
   - **Callback URL**: `https://your-domain.com/webhook/whatsapp`
   - **Verify Token**: the value you set as `META_WA_VERIFY_TOKEN` in `.env`
4. Click **Verify and Save**. Meta will send a GET request to your webhook.

> [!IMPORTANT]
> Your n8n workflow (`whatsapp_chatbot.json`) must already be **active** before this step. The GET verification request happens immediately on click. If n8n is not running, verification will fail.

**How verification works:**

Meta sends:
```
GET https://your-domain.com/webhook/whatsapp
  ?hub.mode=subscribe
  &hub.verify_token=YOUR_VERIFY_TOKEN
  &hub.challenge=RANDOM_STRING
```

Your n8n workflow responds with the `hub.challenge` value as plain text, status 200. Then Meta marks the webhook as verified.

---

## Step 5: Subscribe to Message Events

After verification, still on **WhatsApp → Configuration → Webhook**:

1. Click **Manage** next to Webhook Fields.
2. Subscribe to: **`messages`**
3. Click **Done**.

---

## Step 6: Test in the Sandbox

Meta provides free test numbers you can message immediately without business verification:

1. Go to **WhatsApp → API Setup**.
2. Under **Send and receive messages**, select a test recipient number (your personal WhatsApp).
3. Click **Send Message** to send a template message — this opens the 24-hour conversation window.
4. Reply to that message from WhatsApp. Watch your n8n execution log for the incoming webhook.

---

## Step 7: Create a Permanent Access Token (Production)

The temporary token expires in 24 hours. For production:

1. Go to **Business Settings** (business.facebook.com) → **System Users**.
2. Click **Add** → create a system user with **Admin** role.
3. Click **Generate New Token** → select your app → grant `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
4. Copy the token — it does not expire.
5. Update `META_WA_TOKEN` in your `.env` and in the n8n credential for the WhatsApp send node.

---

## Step 8: Submit for Meta Business Verification

Required to message phone numbers outside your test sandbox (i.e., real users):

1. Go to **Meta Business Suite** → **Security Centre**.
2. Click **Start Verification** and follow the steps (business registration document required).
3. Approval typically takes **1–5 business days**.

> [!NOTE]
> You can continue development in sandbox mode while waiting for verification.

---

## Step 9: Go-Live Checklist

Before switching from sandbox to production:

- [ ] Permanent System User access token in `.env` (not the 24h temporary one)
- [ ] Meta Business Verification approved
- [ ] Webhook verified (green tick in Meta dashboard)
- [ ] `messages` field subscribed
- [ ] `META_APP_SECRET` set in `.env` (used for signature validation in n8n)
- [ ] `ADMIN_PHONE_NUMBER` set in `.env` (for knowledge updater alerts)
- [ ] n8n `whatsapp_chatbot.json` workflow is **Active**
- [ ] End-to-end test: send `"Nitalipa ngapi kwa mshahara wa 80k?"` from real WhatsApp → confirm response within 8 seconds

---

## Payload Reference

### Incoming message (POST from Meta to your webhook)

```json
{
  "object": "whatsapp_business_account",
  "entry": [{
    "changes": [{
      "value": {
        "messaging_product": "whatsapp",
        "messages": [{
          "from": "254712345678",
          "id": "wamid.xxx",
          "timestamp": "1715000000",
          "text": { "body": "Nitalipa ngapi kwa mshahara wa 80k?" },
          "type": "text"
        }]
      }
    }]
  }]
}
```

**n8n expression to extract message text:**
```
{{ $json.body.entry[0].changes[0].value.messages[0].text.body }}
```

**n8n expression to extract sender phone:**
```
{{ $json.body.entry[0].changes[0].value.messages[0].from }}
```

---

### Send reply (POST from n8n to Meta Graph API)

```
POST https://graph.facebook.com/v19.0/{META_WA_PHONE_ID}/messages
Authorization: Bearer {META_WA_TOKEN}
Content-Type: application/json

{
  "messaging_product": "whatsapp",
  "to": "254712345678",
  "type": "text",
  "text": { "body": "Your formatted PAYE response here..." }
}
```

---

## Webhook Signature Validation

Every POST from Meta includes an `X-Hub-Signature-256` header.
The n8n `Validate Signature` Code Node verifies this using `META_APP_SECRET`.

```javascript
const crypto = require('crypto');
const secret  = $env.META_APP_SECRET;
const sigHeader = $input.all()[0].json.headers['x-hub-signature-256'] ?? '';
const sig      = sigHeader.replace('sha256=', '');
const body     = JSON.stringify($input.all()[0].json.body);
const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
if (!sig || sig !== expected) throw new Error('Invalid webhook signature');
```

**Never disable this check in production.** Without it, anyone who knows your webhook URL can send fake tax queries.

---

## 24-Hour Messaging Window

WhatsApp only allows you to reply to a user within **24 hours** of their last message (user-initiated window). Since all interactions in this chatbot are user-initiated, this is not a concern in normal usage.

If you need to send proactive messages (e.g., tax reminders), you must use **approved Message Templates**, which require separate Meta review.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Webhook verification fails | n8n workflow not active | Activate workflow, then retry |
| `hub.challenge` not returned | Wrong IF node condition on GET/POST | Check method comparison in n8n |
| Signature validation fails | `META_APP_SECRET` wrong or body modified | Double-check app secret, ensure raw body used |
| No reply sent | Token expired (24h temp token) | Generate permanent System User token |
| Reply delayed > 8 seconds | LLM latency or Neo4j cold start | Check n8n execution log for slow node |
| "Message failed to send" | Outside 24h window | User must initiate a new message |
