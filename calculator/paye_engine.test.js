/**
 * paye_engine.test.js
 * Automated test suite for the PAYE computation engine.
 * Run: node paye_engine.test.js
 *
 * All expected values hand-calculated against Kenya Finance Act 2023,
 * NSSF Act 2013 Phase 3, SHIF (Oct 2024), AHL (Mar 2024),
 * and Kenya Tax Laws Amendment Act 2024.
 */

const { computePAYE } = require('./paye_engine');

// ─── Test harness ──────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function assertEqual(label, actual, expected, tolerance = 0.01) {
  const ok = Math.abs(actual - expected) <= tolerance;
  if (ok) {
    passed++;
  } else {
    failed++;
    console.error(`  FAIL [${label}]: expected ${expected}, got ${actual}`);
  }
}

function assertThrows(label, fn) {
  try {
    fn();
    failed++;
    console.error(`  FAIL [${label}]: expected an error but none was thrown`);
  } catch {
    passed++;
  }
}

function testScenario(label, gross, expected) {
  console.log(`\nScenario: ${label} (gross = ${gross.toLocaleString()})`);
  const r = computePAYE(gross);
  if (expected.nssf            !== undefined) assertEqual(`${label} - nssf`,            r.nssf,            expected.nssf);
  if (expected.shif            !== undefined) assertEqual(`${label} - shif`,            r.shif,            expected.shif);
  if (expected.ahl             !== undefined) assertEqual(`${label} - ahl`,             r.ahl,             expected.ahl);
  if (expected.taxableIncome   !== undefined) assertEqual(`${label} - taxableIncome`,   r.taxableIncome,   expected.taxableIncome);
  if (expected.incomeTax       !== undefined) assertEqual(`${label} - incomeTax`,       r.incomeTax,       expected.incomeTax);
  if (expected.totalDeductions !== undefined) assertEqual(`${label} - totalDeductions`, r.totalDeductions, expected.totalDeductions);
  if (expected.netPay          !== undefined) assertEqual(`${label} - netPay`,          r.netPay,          expected.netPay);
}

// ─── SCENARIOS ─────────────────────────────────────────────────────────────

// Scenario 1: Gross KES 0 — edge case
// nssf=0, shif=300(min), ahl=0, taxable=0, incomeTax=0, net=-300 (allowed — employer owes SHIF)
testScenario('S01 Gross 0', 0, {
  nssf: 0,
  shif: 300,
  ahl: 0,
  taxableIncome: 0,
  incomeTax: 0,
  netPay: -300,
});

// Scenario 2: Gross KES 1
// nssf=0.06, shif=300(min), ahl=0.015, taxable=0, incomeTax=0
testScenario('S02 Gross 1', 1, {
  nssf: 0.06,
  shif: 300,
  ahl: 0.02,
  taxableIncome: 0,
  incomeTax: 0,
});

// Scenario 3: Gross KES 10,909 — SHIF floor boundary (10909 * 0.0275 = 300.00)
// Exactly at SHIF minimum breakeven
testScenario('S03 SHIF floor boundary 10,909', 10909, {
  shif: 300,
});

// Scenario 4: Gross KES 11,000 — just above SHIF floor (11000 * 0.0275 = 302.50)
testScenario('S04 Above SHIF floor 11,000', 11000, {
  shif: 302.50,
});

// Scenario 5: Gross KES 20,000
// nssf: min(20000,8000)*0.06 + min(12000,64000)*0.06 = 480 + 720 = 1200
// shif: max(20000*0.0275, 300) = 550
// ahl: 20000*0.015 = 300
// taxable: 20000-1200-550-300 = 17950
// grossTax: 17950*0.10 = 1795 → relief 2400 → incomeTax = 0
// net: 20000-1200-550-300-0 = 17950
testScenario('S05 Gross 20,000', 20000, {
  nssf: 1200,
  shif: 550,
  ahl: 300,
  taxableIncome: 17950,
  incomeTax: 0,
  netPay: 17950,
});

// Scenario 6: Gross KES 24,000 — full band 1 taxable
// nssf: 480+960=1440, shif: 660, ahl: 360
// taxable: 24000-1440-660-360 = 21540
// grossTax: 21540*0.10 = 2154 → -2400 → incomeTax=0
testScenario('S06 Gross 24,000', 24000, {
  nssf: 1440,
  shif: 660,
  ahl: 360,
  taxableIncome: 21540,
  incomeTax: 0,
});

// Scenario 7: Gross KES 30,000
// nssf: 480+min(22000,64000)*0.06 = 480+1320=1800
// shif: 825, ahl: 450
// taxable: 30000-1800-825-450 = 26925
// grossTax: 24000*0.10 + 2925*0.25 = 2400+731.25 = 3131.25 → -2400 = 731.25
testScenario('S07 Gross 30,000', 30000, {
  nssf: 1800,
  shif: 825,
  ahl: 450,
  taxableIncome: 26925,
  incomeTax: 731.25,
});

// Scenario 8: Gross KES 32,333 — upper edge of 25% band
// nssf: 480+min(24333,64000)*0.06 = 480+1459.98 = 1939.98
// shif: 889.16, ahl: 484.995
// taxable: 32333-1939.98-889.16-484.995 ≈ 27018.87 (rounds in engine)
testScenario('S08 Gross 32,333 (band 2 boundary)', 32333, {
  nssf: 1939.98,
  shif: 889.16,
  ahl: 485.00,
});

// Scenario 9: Gross KES 40,000
// nssf: 480+min(32000,64000)*0.06 = 480+1920 = 2400
// shif: 1100, ahl: 600
// taxable: 40000-2400-1100-600 = 35900
// grossTax: 24000*0.10 + 8333*0.25 + 3567*0.30 = 2400+2083.25+1070.10 = 5553.35 → -2400 = 3153.35
testScenario('S09 Gross 40,000', 40000, {
  nssf: 2400,
  shif: 1100,
  ahl: 600,
  taxableIncome: 35900,
  incomeTax: 3153.35,
});

// Scenario 10: Gross KES 50,000
// nssf: 480+min(42000,64000)*0.06 = 480+2520 = 3000
// shif: 1375, ahl: 750
// taxable: 50000-3000-1375-750 = 44875
// grossTax: 24000*0.10 + 8333*0.25 + 12542*0.30 = 2400+2083.25+3762.60 = 8245.85 → -2400 = 5845.85
testScenario('S10 Gross 50,000', 50000, {
  nssf: 3000,
  shif: 1375,
  ahl: 750,
  taxableIncome: 44875,
  incomeTax: 5845.85,
});

// Scenario 11: Gross KES 72,000 — NSSF Tier II maxes out (UEL boundary)
// nssf: 480+min(64000,64000)*0.06 = 480+3840 = 4320 (max NSSF)
// shif: 1980, ahl: 1080
// taxable: 72000-4320-1980-1080 = 64620
// grossTax: 24000*0.10 + 8333*0.25 + 32287*0.30 = 2400+2083.25+9686.10 = 14169.35 → -2400 = 11769.35
testScenario('S11 Gross 72,000 (NSSF UEL)', 72000, {
  nssf: 4320,
  shif: 1980,
  ahl: 1080,
  taxableIncome: 64620,
  incomeTax: 11769.35,
});

// Scenario 12: Gross KES 80,000 — above NSSF UEL (nssf stays at 4320)
// nssf: 4320 (capped), shif: 2200, ahl: 1200
// taxable: 80000-4320-2200-1200 = 72280
// grossTax: 24000*0.10 + 8333*0.25 + 39947*0.30 = 2400+2083.25+11984.10 = 16467.35 → -2400 = 14067.35
testScenario('S12 Gross 80,000 (above NSSF cap)', 80000, {
  nssf: 4320,
  shif: 2200,
  ahl: 1200,
  taxableIncome: 72280,
  incomeTax: 14067.35,
});

// Scenario 13: Gross KES 100,000
// nssf: 4320, shif: 2750, ahl: 1500
// taxable: 100000-4320-2750-1500 = 91430
// grossTax: 24000*0.10 + 8333*0.25 + 59097*0.30 = 2400+2083.25+17729.10 = 22212.35 → -2400 = 19812.35
testScenario('S13 Gross 100,000', 100000, {
  nssf: 4320,
  shif: 2750,
  ahl: 1500,
  taxableIncome: 91430,
  incomeTax: 19812.35,
});

// Scenario 14: Gross KES 150,000
// nssf: 4320, shif: 4125, ahl: 2250
// taxable: 150000-4320-4125-2250 = 139305
// grossTax: 24000*0.10 + 8333*0.25 + 106972*0.30 = 2400+2083.25+32091.60 = 36574.85 → -2400 = 34174.85
testScenario('S14 Gross 150,000', 150000, {
  nssf: 4320,
  shif: 4125,
  ahl: 2250,
  taxableIncome: 139305,
  incomeTax: 34174.85,
});

// Scenario 15: Gross KES 200,000
// nssf: 4320, shif: 5500, ahl: 3000
// taxable: 200000-4320-5500-3000 = 187180
// grossTax: 24000*0.10 + 8333*0.25 + 154847*0.30 = 2400+2083.25+46454.10 = 50937.35 → -2400 = 48537.35
testScenario('S15 Gross 200,000', 200000, {
  nssf: 4320,
  shif: 5500,
  ahl: 3000,
  taxableIncome: 187180,
  incomeTax: 48537.35,
});

// Scenario 16: Gross KES 300,000
// nssf: 4320, shif: 8250, ahl: 4500
// taxable: 300000-4320-8250-4500 = 282930
// grossTax: 24000*0.10 + 8333*0.25 + 250597*0.30 = 2400+2083.25+75179.10 = 79662.35 → -2400 = 77262.35
testScenario('S16 Gross 300,000', 300000, {
  nssf: 4320,
  shif: 8250,
  ahl: 4500,
  taxableIncome: 282930,
  incomeTax: 77262.35,
});

// Scenario 17: Gross KES 500,000 — exactly at 32.5% band entry
// nssf: 4320, shif: 13750, ahl: 7500
// taxable: 500000-4320-13750-7500 = 474430
// grossTax: 24000*0.10 + 8333*0.25 + 442097*0.30 = 2400+2083.25+132629.10 = 137112.35 → -2400 = 134712.35
testScenario('S17 Gross 500,000 (32.5% band entry)', 500000, {
  nssf: 4320,
  shif: 13750,
  ahl: 7500,
  taxableIncome: 474430,
  incomeTax: 134712.35,
});

// Scenario 18: Gross KES 600,000
// nssf: 4320, shif: 16500, ahl: 9000
// taxable: 600000-4320-16500-9000 = 570180
// grossTax: 24000*0.10 + 8333*0.25 + 467667*0.30 + 70180*0.325
//         = 2400+2083.25+140300.10+22808.50 = 167591.85 → -2400 = 165191.85
testScenario('S18 Gross 600,000', 600000, {
  nssf: 4320,
  shif: 16500,
  ahl: 9000,
  taxableIncome: 570180,
  incomeTax: 165191.85,
});

// Scenario 19: Gross KES 800,000 — exactly at 35% band entry
// nssf: 4320, shif: 22000, ahl: 12000
// taxable: 800000-4320-22000-12000 = 761680
// grossTax: 24000*0.10 + 8333*0.25 + 467667*0.30 + 261680*0.325
//         = 2400+2083.25+140300.10+85046 = 229829.35 → -2400 = 227429.35
testScenario('S19 Gross 800,000 (35% band entry)', 800000, {
  nssf: 4320,
  shif: 22000,
  ahl: 12000,
  taxableIncome: 761680,
  incomeTax: 227429.35,
});

// Scenario 20: Gross KES 1,000,000
// nssf: 4320, shif: 27500, ahl: 15000
// taxable: 1000000-4320-27500-15000 = 953180
// grossTax: 24000*0.10 + 8333*0.25 + 467667*0.30 + 300000*0.325 + 153180*0.35
//         = 2400+2083.25+140300.10+97500+53613 = 295896.35 → -2400 = 293496.35
testScenario('S20 Gross 1,000,000', 1000000, {
  nssf: 4320,
  shif: 27500,
  ahl: 15000,
  taxableIncome: 953180,
  incomeTax: 293496.35,
});

// Scenario 21: Gross KES 8,000 — exactly at NSSF Tier I cap (LEL)
// nssf: 8000*0.06 = 480 (Tier II = 0)
testScenario('S21 Gross 8,000 (NSSF LEL)', 8000, {
  nssf: 480,
});

// Scenario 22: Gross KES 8,001 — one cent above LEL, Tier II kicks in
// nssf: 480 + 1*0.06 = 480.06
testScenario('S22 Gross 8,001 (Tier II starts)', 8001, {
  nssf: 480.06,
});

// Scenario 23: Gross KES 15,000 — minimum wage area
// nssf: 480 + min(7000,64000)*0.06 = 480+420 = 900
// shif: max(15000*0.0275,300) = 412.50
// ahl: 225
// taxable: 15000-900-412.50-225 = 13462.50
// grossTax: 13462.50*0.10 = 1346.25 → -2400 → incomeTax=0
testScenario('S23 Gross 15,000 (min wage area)', 15000, {
  nssf: 900,
  shif: 412.50,
  ahl: 225,
  taxableIncome: 13462.50,
  incomeTax: 0,
});

// Scenario 24: Gross KES 25,000 — first rand of 25% band in taxable
testScenario('S24 Gross 25,000', 25000, {
  nssf: 1500,
  shif: 687.50,
  ahl: 375,
});

// Scenario 25: Gross KES 35,000 — solidly in 25% band
testScenario('S25 Gross 35,000', 35000, {
  nssf: 2100,
  shif: 962.50,
  ahl: 525,
});

// Scenario 26: Gross KES 45,000 — straddling band 2/3 boundary
testScenario('S26 Gross 45,000', 45000, {
  nssf: 2700,   // TierI=480, TierII=min(37000,64000)*0.06=2220 → total=2700
  shif: 1237.50,
  ahl: 675,
});

// Scenario 27: Gross KES 500,001 — one KES into 32.5% band
testScenario('S27 Gross 500,001', 500001, {
  nssf: 4320,
  ahl: 7500.02,
});

// Scenario 28: Gross KES 800,001 — one KES into 35% band
testScenario('S28 Gross 800,001', 800001, {
  nssf: 4320,
  shif: 22000.03,
});

// Scenario 29: Gross KES 1,500,000 — very high earner
// nssf: 4320, shif: 41250, ahl: 22500
// taxable: 1500000-4320-41250-22500 = 1431930
// grossTax: 24000*0.10 + 8333*0.25 + 467667*0.30 + 300000*0.325 + 631930*0.35
//         = 2400+2083.25+140300.10+97500+221175.50 = 463458.85 → -2400 = 461058.85
testScenario('S29 Gross 1,500,000 (very high earner)', 1500000, {
  nssf: 4320,
  shif: 41250,
  ahl: 22500,
  taxableIncome: 1431930,
  incomeTax: 461058.85,
});

// Scenario 30: Gross KES 2,000,000 — extreme high earner
// nssf: 4320, shif: 55000, ahl: 30000
// taxable: 2000000-4320-55000-30000 = 1910680
// grossTax: 24000*0.10 + 8333*0.25 + 467667*0.30 + 300000*0.325 + 1110680*0.35
//         = 2400+2083.25+140300.10+97500+388738 = 631021.35 → -2400 = 628621.35
testScenario('S30 Gross 2,000,000 (extreme)', 2000000, {
  nssf: 4320,
  shif: 55000,
  ahl: 30000,
  taxableIncome: 1910680,
  incomeTax: 628621.35,
});

// ─── Edge cases: fractional salaries ──────────────────────────────────────

testScenario('S31 Gross 10,909.09 (SHIF breakeven)', 10909.09, {
  shif: 300,
});

testScenario('S32 Gross 12,500.50 (fractional)', 12500.50, {
  nssf: 750.03,
  shif: 343.76,
  ahl: 187.51,
});

// ─── Structural / property checks ─────────────────────────────────────────

console.log('\n--- Structural checks ---');

// netPay = grossMonthly - totalDeductions
[0, 10000, 50000, 200000, 1000000].forEach(g => {
  const r = computePAYE(g);
  const expectedNet = Math.round((g - r.totalDeductions) * 100) / 100;
  assertEqual(`S33-S37 netPay identity gross=${g}`, r.netPay, expectedNet, 0.02);
});

// totalDeductions = nssf + shif + ahl + incomeTax
[10000, 50000, 200000].forEach(g => {
  const r = computePAYE(g);
  const expectedTotal = Math.round((r.nssf + r.shif + r.ahl + r.incomeTax) * 100) / 100;
  assertEqual(`S38-S40 deductions identity gross=${g}`, r.totalDeductions, expectedTotal, 0.02);
});

// incomeTax is never negative
[0, 5000, 10000, 24000, 50000, 1000000].forEach(g => {
  const r = computePAYE(g);
  assertEqual(`S41-S46 incomeTax >= 0 gross=${g}`, Math.max(r.incomeTax, 0), r.incomeTax, 0);
});

// personalRelief is always 2400
[10000, 50000, 500000].forEach(g => {
  const r = computePAYE(g);
  assertEqual(`S47-S49 personalRelief=2400 gross=${g}`, r.personalRelief, 2400, 0);
});

// NSSF never exceeds 4320
const nssfMax = computePAYE(500000).nssf;
assertEqual('S50 NSSF capped at 4320 for high earner', nssfMax, 4320, 0);

// ─── Input validation ─────────────────────────────────────────────────────

console.log('\n--- Input validation ---');
assertThrows('IV1 NaN input', () => computePAYE(NaN));
assertThrows('IV2 string input', () => computePAYE('50000'));
assertThrows('IV3 negative input', () => computePAYE(-1));

// ─── Report ───────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`\n${'='.repeat(50)}`);
console.log(`RESULT: ${passed}/${total} tests passed`);
if (failed > 0) {
  console.log(`FAILED: ${failed} test(s)`);
  process.exit(1);
} else {
  console.log('ALL TESTS PASSED ✓');
  process.exit(0);
}
