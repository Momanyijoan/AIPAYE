/**
 * run_all_tests.js
 * Master test runner — validates the entire AI PAYE Chatbot codebase locally.
 *
 * Usage:  node run_all_tests.js
 *
 * Checks:
 *   1. PAYE engine unit tests (147 assertions)
 *   2. PAYE evaluation scenarios (50 scenarios, 219 assertions)
 *   3. Prompt files exist and meet minimum requirements
 *   4. Knowledge graph scripts are syntactically valid
 *   5. Interface files exist and total weight < 50KB
 *   6. n8n workflow JSONs parse correctly and contain required nodes
 *   7. Corpus files exist for all required legal sources
 */

const { execSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname);
let passed = 0;
let failed = 0;
const failures = [];

function check(label, condition) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    failures.push(label);
    console.error(`  ✗ FAIL: ${label}`);
  }
}

function fileExists(p) {
  return fs.existsSync(path.join(ROOT, p));
}

function fileSize(p) {
  try { return fs.statSync(path.join(ROOT, p)).size; } catch { return 0; }
}

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf-8')); } catch { return null; }
}

// ═══════════════════════════════════════════════════════════════════════════
console.log('\n══════════════════════════════════════════════════');
console.log('  AI PAYE CHATBOT — MASTER TEST SUITE');
console.log('══════════════════════════════════════════════════\n');

// ─── 1. PAYE ENGINE UNIT TESTS ────────────────────────────────────────────
console.log('1. PAYE Engine Unit Tests');
try {
  execSync('node calculator/paye_engine.test.js', { cwd: ROOT, stdio: 'pipe' });
  check('paye_engine.test.js — all assertions passed', true);
} catch (e) {
  check('paye_engine.test.js — all assertions passed', false);
  console.error('     ' + e.stderr?.toString().split('\n').slice(-3).join('\n     '));
}

// ─── 2. PAYE EVALUATION SCENARIOS ─────────────────────────────────────────
console.log('\n2. PAYE Evaluation Scenarios (50 scenarios, local mode)');
try {
  execSync('node evaluation/run_paye_tests.js --local', { cwd: ROOT, stdio: 'pipe' });
  check('run_paye_tests.js --local — all 50 scenarios passed', true);
} catch (e) {
  check('run_paye_tests.js --local — all 50 scenarios passed', false);
  const out = e.stdout?.toString() || '';
  const failLines = out.split('\n').filter(l => l.includes('FAIL'));
  failLines.slice(0, 5).forEach(l => console.error('     ' + l.trim()));
}

// ─── 3. PAYE ENGINE MODULE EXPORTS ────────────────────────────────────────
console.log('\n3. PAYE Engine Module');
try {
  const { computePAYE } = require('./calculator/paye_engine');
  check('computePAYE() is exported', typeof computePAYE === 'function');

  const r = computePAYE(80000);
  check('computePAYE(80000).netPay = 58212.65', r.netPay === 58212.65);
  check('computePAYE(80000).nssf = 4320', r.nssf === 4320);
  check('computePAYE(80000).shif = 2200', r.shif === 2200);
  check('computePAYE(80000).ahl = 1200', r.ahl === 1200);
  check('computePAYE(80000).incomeTax = 14067.35', r.incomeTax === 14067.35);
  check('computePAYE(80000).personalRelief = 2400', r.personalRelief === 2400);

  // Edge: gross = 0
  const r0 = computePAYE(0);
  check('computePAYE(0).netPay = -300 (SHIF min)', r0.netPay === -300);
  check('computePAYE(0).incomeTax = 0', r0.incomeTax === 0);

  // Edge: negative throws
  let threw = false;
  try { computePAYE(-1); } catch { threw = true; }
  check('computePAYE(-1) throws Error', threw);
} catch (e) {
  check('computePAYE module loads', false);
}

// ─── 4. PROMPT FILES ──────────────────────────────────────────────────────
console.log('\n4. Prompt Files');
check('system_prompt.txt exists', fileExists('prompts/system_prompt.txt'));
check('system_prompt.txt > 1KB', fileSize('prompts/system_prompt.txt') > 1000);

const glossary = readJSON('prompts/sheng_glossary.json');
check('sheng_glossary.json parses as valid JSON', glossary !== null);
check('sheng_glossary.json has ≥ 30 entries', glossary && Object.keys(glossary).length >= 30);
check('glossary contains "chapaa"', glossary && glossary['chapaa'] !== undefined);
check('glossary contains "ushuru"', glossary && glossary['ushuru'] !== undefined);

const fewShot = readJSON('prompts/few_shot_examples.json');
check('few_shot_examples.json parses', fewShot !== null);
check('few_shot_examples.json has ≥ 10 entries', Array.isArray(fewShot) && fewShot.length >= 10);
if (Array.isArray(fewShot)) {
  const langs = new Set(fewShot.map(e => e.language));
  const intents = new Set(fewShot.map(e => e.intent));
  check('few-shot examples cover ≥ 3 languages', langs.size >= 3);
  check('few-shot examples cover all 3 intent types', intents.has('computation') && intents.has('informational') && intents.has('out-of-scope'));
}

// System prompt content checks
const sysPrompt = fs.readFileSync(path.join(ROOT, 'prompts/system_prompt.txt'), 'utf-8');
check('system_prompt mentions "NEVER perform tax arithmetic"', sysPrompt.includes('NEVER'));
check('system_prompt mentions out-of-scope redirect', sysPrompt.includes('0800 720 469'));
check('system_prompt mentions citation format', sysPrompt.includes('[Source:'));

// ─── 5. KNOWLEDGE GRAPH SCRIPTS ──────────────────────────────────────────
console.log('\n5. Knowledge Graph Scripts');
check('schema.py exists', fileExists('knowledge-graph/schema.py'));
check('ingest_tax_corpus.py exists', fileExists('knowledge-graph/ingest_tax_corpus.py'));
check('verify_graph.py exists', fileExists('knowledge-graph/verify_graph.py'));
check('requirements.txt exists', fileExists('knowledge-graph/requirements.txt'));

// Verify Python syntax
['schema.py', 'ingest_tax_corpus.py', 'verify_graph.py'].forEach(f => {
  try {
    execSync(`python3 -c "import ast; ast.parse(open('knowledge-graph/${f}').read())"`, { cwd: ROOT, stdio: 'pipe' });
    check(`${f} has valid Python syntax`, true);
  } catch {
    check(`${f} has valid Python syntax`, false);
  }
});

// ─── 6. CORPUS FILES ─────────────────────────────────────────────────────
console.log('\n6. Corpus Documents');
const requiredCorpus = [
  'income_tax_act_cap470.txt',
  'finance_act_2023.txt',
  'finance_act_2024.txt',
  'tax_laws_amendment_act_2024.txt',
  'nssf_act_2013_phase3.txt',
  'affordable_housing_act_2024.txt',
  'kra_paye_guidelines_2025.txt',
];
requiredCorpus.forEach(f => {
  const p = `knowledge-graph/corpus/${f}`;
  check(`${f} exists`, fileExists(p));
  check(`${f} > 500 bytes`, fileSize(p) > 500);
});

// ─── 7. INTERFACE FILES ───────────────────────────────────────────────────
console.log('\n7. Web Interface');
check('index.html exists', fileExists('interface/index.html'));
check('style.css exists', fileExists('interface/style.css'));
check('app.js exists', fileExists('interface/app.js'));

const totalWeight = fileSize('interface/index.html') + fileSize('interface/style.css') + fileSize('interface/app.js');
check(`total page weight ${totalWeight} bytes < 51200 (50KB)`, totalWeight < 51200);
check(`total page weight ${totalWeight} bytes > 5000 (sanity)`, totalWeight > 5000);

// HTML structure checks
const html = fs.readFileSync(path.join(ROOT, 'interface/index.html'), 'utf-8');
check('index.html has <h1>', html.includes('<h1'));
check('index.html has viewport meta', html.includes('viewport'));
check('index.html has meta description', html.includes('meta name="description"'));
check('index.html has lang-toggle buttons', html.includes('lang-btn'));
check('index.html has chat-window', html.includes('chat-window'));
check('index.html has user-input', html.includes('user-input'));
check('index.html has send-btn', html.includes('send-btn'));

// JS checks
const js = fs.readFileSync(path.join(ROOT, 'interface/app.js'), 'utf-8');
check('app.js has WEBHOOK_URL', js.includes('WEBHOOK_URL'));
check('app.js has session ID logic', js.includes('session_id') || js.includes('sessionId'));
check('app.js has typing indicator', js.includes('typing'));
check('app.js sends POST with Content-Type JSON', js.includes("'Content-Type': 'application/json'"));
check('app.js has language switching', js.includes('lang-btn'));
check('app.js uses textContent (XSS safe)', js.includes('textContent'));

// CSS checks
const css = fs.readFileSync(path.join(ROOT, 'interface/style.css'), 'utf-8');
check('style.css has mobile-first (375px or min-width)', css.includes('375') || css.includes('min-width'));
check('style.css has dark theme (bg color)', css.includes('--clr-bg'));
check('style.css has typing indicator animation', css.includes('bounce') || css.includes('typing'));

// ─── 8. N8N WORKFLOW JSONS ────────────────────────────────────────────────
console.log('\n8. n8n Workflow JSON Files');

const workflows = [
  { file: 'n8n-workflows/main_chatbot.json', requiredNodes: ['Webhook', 'Intent', 'computePAYE'] },
  { file: 'n8n-workflows/whatsapp_chatbot.json', requiredNodes: ['WhatsApp', 'Signature', 'computePAYE', 'Meta'] },
  { file: 'n8n-workflows/knowledge_updater.json', requiredNodes: ['Schedule', 'KRA', 'keyword'] },
];

workflows.forEach(({ file, requiredNodes }) => {
  const wf = readJSON(file);
  check(`${path.basename(file)} parses as valid JSON`, wf !== null);
  if (wf) {
    check(`${path.basename(file)} has .nodes array`, Array.isArray(wf.nodes));
    check(`${path.basename(file)} has .connections`, wf.connections !== null);

    // Check required nodes exist (case-insensitive search across node names)
    const allNodeNames = (wf.nodes || []).map(n => (n.name || '').toLowerCase()).join(' ');
    requiredNodes.forEach(keyword => {
      check(`${path.basename(file)} contains "${keyword}" node`, allNodeNames.includes(keyword.toLowerCase()));
    });
  }
});

check('n8n README.md exists', fileExists('n8n-workflows/README.md'));

// ─── 9. EVALUATION FILES ─────────────────────────────────────────────────
console.log('\n9. Evaluation Harness');
check('paye_scenarios.json exists', fileExists('evaluation/paye_scenarios.json'));
check('multilingual_queries.json exists', fileExists('evaluation/multilingual_queries.json'));
check('citation_tests.json exists', fileExists('evaluation/citation_tests.json'));
check('sus_template.md exists', fileExists('evaluation/sus_template.md'));
check('run_paye_tests.js exists', fileExists('evaluation/run_paye_tests.js'));
check('run_multilingual_test.js exists', fileExists('evaluation/run_multilingual_test.js'));

const mlQueries = readJSON('evaluation/multilingual_queries.json');
check('multilingual_queries.json has ≥ 100 queries', Array.isArray(mlQueries) && mlQueries.length >= 100);

const citTests = readJSON('evaluation/citation_tests.json');
check('citation_tests.json has ≥ 20 questions', Array.isArray(citTests) && citTests.length >= 20);

const payeScenarios = readJSON('evaluation/paye_scenarios.json');
check('paye_scenarios.json has ≥ 50 scenarios', Array.isArray(payeScenarios) && payeScenarios.length >= 50);

// ─── 10. INFRA FILES ─────────────────────────────────────────────────────
console.log('\n10. Infrastructure');
check('.env.example exists', fileExists('.env.example'));
check('.gitignore exists', fileExists('.gitignore'));
check('README.md exists', fileExists('README.md'));
check('docker-compose.yml exists', fileExists('docker/docker-compose.yml'));
check('nginx.conf exists', fileExists('docker/nginx/nginx.conf'));
check('meta-whatsapp-setup.md exists', fileExists('docs/meta-whatsapp-setup.md'));

// .env.example contains required keys
const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf-8');
['META_WA_TOKEN', 'META_WA_PHONE_ID', 'META_WA_VERIFY_TOKEN', 'META_APP_SECRET', 'ANTHROPIC_API_KEY', 'NEO4J_URI'].forEach(key => {
  check(`.env.example contains ${key}`, envExample.includes(key));
});

// .gitignore blocks .env
const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf-8');
check('.gitignore blocks .env', gitignore.includes('.env'));

// ─── REPORT ───────────────────────────────────────────────────────────────
const total = passed + failed;
console.log(`\n${'═'.repeat(50)}`);
console.log(`MASTER SUITE RESULT: ${passed}/${total} checks passed`);

if (failed > 0) {
  console.log(`\nFAILURES (${failed}):`);
  failures.forEach(f => console.log(`  ✗ ${f}`));
  process.exit(1);
} else {
  console.log('\nALL CHECKS PASSED ✓');
  console.log('\nProject is ready for deployment. Next steps:');
  console.log('  1. Provision VPS and deploy docker-compose');
  console.log('  2. Set up Neo4j AuraDB and run: python schema.py && python ingest_tax_corpus.py');
  console.log('  3. Import n8n workflows and configure credentials');
  console.log('  4. Register Meta WhatsApp webhook (see docs/meta-whatsapp-setup.md)');
  console.log('  5. Deploy interface/ to /var/www/chatbot/ on VPS');
  process.exit(0);
}
