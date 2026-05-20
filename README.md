# AI PAYE Chatbot
### JKUAT Final Year Project — Kenyan PAYE Tax Compliance Assistant

A production-grade conversational tax assistant that answers PAYE queries in **English, Kiswahili, and Sheng** via a web interface and **WhatsApp (Meta Cloud API)**.

---

## Quick Start

### Prerequisites
- Node.js 20+
- Python 3.11+
- Docker + Docker Compose
- A VPS (4GB RAM, 2 vCPU minimum)
- Accounts: Neo4j AuraDB (free), Anthropic (Claude API), Meta Developer (WhatsApp Cloud API)

### 1. Clone and configure
```bash
git clone https://github.com/you/ai-paye-chatbot.git
cd ai-paye-chatbot
cp .env.example .env
# Edit .env — fill in ALL secrets
```

### 2. Test the PAYE engine locally (no server needed)
```bash
cd calculator
node paye_engine.test.js
# Expected: 147/147 tests passed ✓
```

### 3. Run the full evaluation suite locally
```bash
node evaluation/run_paye_tests.js --local
# Expected: 50/50 PASSED ✓
```

### 4. Set up Neo4j knowledge graph
```bash
cd knowledge-graph
pip install -r requirements.txt
python schema.py
python ingest_tax_corpus.py
python verify_graph.py
# Expected: ALL CHECKS PASSED ✓
```

### 5. Deploy to VPS
```bash
# On your VPS:
cd docker
docker compose up -d
certbot --nginx -d your-domain.com

# Deploy web UI:
scp -r interface/ user@your-vps:/var/www/chatbot/
```

### 6. Import n8n workflows
See `n8n-workflows/README.md`.

### 7. Configure Meta WhatsApp webhook
- Webhook URL: `https://your-domain.com/webhook/whatsapp`
- Verify Token: value of `META_WA_VERIFY_TOKEN` in `.env`
- Subscribe to: `messages`

---

## Architecture

```
WhatsApp / Web UI
       ↓ HTTPS POST
     Nginx (reverse proxy)
       ↓
      n8n (self-hosted, Docker)
       ├── Intent Detection (Claude claude-sonnet-4-20250514)
       ├── Neo4j AuraDB (GraphRAG — Cypher only)
       ├── Code Node (deterministic computePAYE())
       └── LLM Response (Claude claude-sonnet-4-20250514 + Double-Prompt)
```

**Rule:** The LLM never does arithmetic. The Code Node does all calculations.

---

## Statutory Rates (January 2026)

| Deduction | Rate | Source |
|---|---|---|
| PAYE | 10% / 25% / 30% / 32.5% / 35% (progressive) | Finance Act 2023 |
| NSSF Phase 3 | 6% of salary (max KES 4,320/month) | NSSF Act 2013 (Third Schedule) |
| SHIF | 2.75% of gross (min KES 300/month) | Social Health Insurance Act 2023 |
| AHL | 1.5% of gross | Affordable Housing Act 2024 |
| Personal Relief | KES 2,400/month | Income Tax Act Cap 470 |

All three deductions (NSSF, SHIF, AHL) reduce taxable income since 27 Dec 2024.
[Source: Kenya Tax Laws Amendment Act 2024]

---

## Project Structure

```
calculator/          — PAYE engine + test suite
knowledge-graph/     — Neo4j schema, ingestion, and verification scripts
n8n-workflows/       — Import-ready workflow JSONs
interface/           — Vanilla HTML/CSS/JS web chat UI (< 50KB)
prompts/             — System prompt, Sheng glossary, few-shot examples
evaluation/          — 100 multilingual queries, 50 PAYE scenarios, SUS template
docker/              — docker-compose.yml + nginx.conf
```

---

## Evaluation Targets

| Dimension | Target |
|---|---|
| PAYE computation accuracy | 100% (deterministic) |
| Multilingual intent accuracy | ≥ 85% overall |
| English accuracy | ≥ 95% |
| Kiswahili accuracy | ≥ 85–90% |
| Sheng accuracy | ≥ 80% |
| Legal citation fidelity | ≥ 90% |
| SUS usability score | ≥ 70 (n ≥ 20) |
| End-to-end latency | 3–8 seconds on 4G |

---

## License
MIT — JKUAT Final Year Project
