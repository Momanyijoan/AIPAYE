/**
 * run_paye_tests.js
 * Evaluation runner — Milestone 9, Step 2.
 *
 * Runs all 50 PAYE scenarios from paye_scenarios.json against the live webhook
 * and compares results to expected values.
 *
 * Usage:
 *   WEBHOOK_URL=https://your-domain.com/webhook/paye-chat node run_paye_tests.js
 *
 * Also works against the local engine directly (no server needed):
 *   node run_paye_tests.js --local
 */

const { computePAYE } = require('../calculator/paye_engine');
const scenarios = require('./paye_scenarios.json');

const WEBHOOK_URL = process.env.WEBHOOK_URL ?? 'https://your-domain.com/webhook/paye-chat';
const LOCAL_MODE  = process.argv.includes('--local');
const TOLERANCE   = 0.02; // KES 0.02 max rounding difference

let passed = 0, failed = 0;

function assertEqual(label, actual, expected) {
  if (Math.abs(actual - expected) <= TOLERANCE) {
    passed++;
  } else {
    failed++;
    console.error(`  FAIL [${label}]: expected ${expected}, got ${actual} (diff ${(actual - expected).toFixed(4)})`);
  }
}

async function fetchWebhookResult(gross) {
  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `What is my PAYE for a gross monthly salary of KES ${gross}?`,
      language: 'en',
      session_id: `eval-paye-${Date.now()}`,
    }),
  });
  const data = await res.json();
  // Parse netPay from the reply text using a simple regex
  // (real eval: compare the full breakdown JSON returned by the webhook)
  const match = data.reply?.match(/net.*?pay.*?KES\s*([\d,]+(?:\.\d{2})?)/i);
  return match ? parseFloat(match[1].replace(/,/g, '')) : null;
}

async function runScenario(scenario) {
  const { id, gross, expected } = scenario;
  console.log(`Running ${id} (gross = ${gross.toLocaleString()})…`);

  if (LOCAL_MODE) {
    // Direct engine test — fastest, no network
    const result = computePAYE(gross);
    Object.keys(expected).forEach(key => assertEqual(`${id}.${key}`, result[key], expected[key]));
  } else {
    // Webhook test — tests the full pipeline
    try {
      const netPay = await fetchWebhookResult(gross);
      if (netPay === null) {
        failed++;
        console.error(`  FAIL [${id}]: could not parse netPay from webhook response`);
      } else {
        assertEqual(`${id}.netPay`, netPay, expected.netPay);
      }
    } catch (err) {
      failed++;
      console.error(`  FAIL [${id}]: ${err.message}`);
    }
  }
}

async function main() {
  const mode = LOCAL_MODE ? 'LOCAL (direct engine)' : `WEBHOOK (${WEBHOOK_URL})`;
  console.log(`\nPAYE Evaluation — Mode: ${mode}`);
  console.log(`Scenarios: ${scenarios.length}\n${'─'.repeat(50)}`);

  for (const scenario of scenarios) {
    await runScenario(scenario);
  }

  const total = passed + failed;
  console.log(`\n${'='.repeat(50)}`);
  console.log(`RESULT: ${passed}/${total} passed`);
  if (failed > 0) {
    console.error(`FAILED: ${failed} scenario(s)`);
    process.exit(1);
  } else {
    console.log('ALL SCENARIOS PASSED ✓');
  }
}

main();
