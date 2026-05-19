/**
 * run_multilingual_test.js
 * Evaluation runner — Milestone 9, Step 1.
 *
 * Sends 100 queries to the webhook and compares the returned intent
 * classification to ground-truth labels.
 *
 * Usage:
 *   WEBHOOK_URL=https://your-domain.com/webhook/paye-chat node run_multilingual_test.js
 *
 * Output: accuracy per language group + overall accuracy
 */

const queries = require('./multilingual_queries.json');
const WEBHOOK_URL = process.env.WEBHOOK_URL ?? 'https://your-domain.com/webhook/paye-chat';

const stats = {
  total: 0, correct: 0,
  byLanguage: {
    english:    { total: 0, correct: 0 },
    kiswahili:  { total: 0, correct: 0 },
    sheng:      { total: 0, correct: 0 },
  },
  byIntent: {
    computation:   { total: 0, correct: 0 },
    informational: { total: 0, correct: 0 },
    'out-of-scope': { total: 0, correct: 0 },
  },
  failures: [],
};

async function classify(query) {
  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message:    query.text,
      language:   'auto',
      session_id: `eval-ml-${Date.now()}`,
      _eval_mode: true,  // hint to the workflow to return intent in response
    }),
  });
  const data = await res.json();
  // The webhook returns { reply: '...', intent: '...' } in eval mode
  return data.intent ?? extractIntentFromReply(data.reply ?? '');
}

function extractIntentFromReply(reply) {
  const lower = reply.toLowerCase();
  if (lower.includes('outside my scope') || lower.includes('nje ya') || lower.includes('nje ya mada')) return 'out-of-scope';
  if (lower.includes('kes') && /\d{3,}/.test(reply)) return 'computation';
  return 'informational';
}

function pct(a, b) { return b === 0 ? 'N/A' : `${((a / b) * 100).toFixed(1)}%`; }

async function main() {
  console.log(`\nMultilingual Accuracy Evaluation`);
  console.log(`Webhook: ${WEBHOOK_URL}`);
  console.log(`Queries: ${queries.length}\n${'─'.repeat(50)}`);

  for (const q of queries) {
    let returnedIntent;
    try {
      returnedIntent = await classify(q);
    } catch (err) {
      returnedIntent = '__error__';
      console.error(`ERROR on ${q.id}: ${err.message}`);
    }

    const correct = returnedIntent === q.expectedIntent;
    stats.total++;
    if (correct) stats.correct++;

    if (stats.byLanguage[q.language]) {
      stats.byLanguage[q.language].total++;
      if (correct) stats.byLanguage[q.language].correct++;
    }
    if (stats.byIntent[q.expectedIntent]) {
      stats.byIntent[q.expectedIntent].total++;
      if (correct) stats.byIntent[q.expectedIntent].correct++;
    }

    if (!correct) {
      stats.failures.push({ id: q.id, lang: q.language, expected: q.expectedIntent, got: returnedIntent, text: q.text });
      console.log(`  FAIL [${q.id}] expected=${q.expectedIntent} got=${returnedIntent}`);
    }

    // Small delay to avoid rate-limiting the webhook
    await new Promise(r => setTimeout(r, 300));
  }

  console.log(`\n${'='.repeat(50)}`);
  console.log('RESULTS BY LANGUAGE:');
  for (const [lang, s] of Object.entries(stats.byLanguage)) {
    console.log(`  ${lang.padEnd(12)}: ${s.correct}/${s.total} (${pct(s.correct, s.total)})`);
  }
  console.log('\nRESULTS BY INTENT:');
  for (const [intent, s] of Object.entries(stats.byIntent)) {
    console.log(`  ${intent.padEnd(14)}: ${s.correct}/${s.total} (${pct(s.correct, s.total)})`);
  }
  console.log(`\nOVERALL: ${stats.correct}/${stats.total} (${pct(stats.correct, stats.total)})`);
  console.log(`TARGET:  ≥85% overall | ≥95% English | ≥85% Kiswahili | ≥80% Sheng`);

  if (stats.failures.length > 0) {
    console.log(`\nFAILURES (${stats.failures.length}):`);
    stats.failures.forEach(f => console.log(`  [${f.id}] ${f.lang} | expected: ${f.expected} | got: ${f.got} | "${f.text.slice(0, 60)}"`));
  }
}

main();
