/**
 * paye_engine.js
 * Deterministic PAYE computation engine for Kenya (as of January 2026).
 *
 * Statutory basis:
 *   - PAYE bands:     Finance Act 2023 (effective 1 July 2023)
 *   - NSSF Phase 3:   NSSF Act 2013 Third Schedule (effective 1 Feb 2025)
 *   - SHIF:           Social Health Insurance Act 2023 (effective October 2024)
 *   - AHL:            Affordable Housing Act 2024 (effective March 2024)
 *   - Deductions:     Kenya Tax Laws Amendment Act 2024 (effective 27 Dec 2024)
 *   - Personal Relief: KES 2,400/month (SHIF and AHL reliefs REPEALED Dec 2024)
 *
 * DO NOT let an LLM call this function with pre-computed sub-values.
 * Always pass only grossMonthly. The function computes everything internally.
 */

function computePAYE(grossMonthly) {
  if (typeof grossMonthly !== 'number' || isNaN(grossMonthly)) {
    throw new Error('grossMonthly must be a number');
  }
  if (grossMonthly < 0) {
    throw new Error('grossMonthly cannot be negative');
  }

  // --- NSSF Phase 3 (effective 1 Feb 2025) ---
  // NSSF Act 2013, Third Schedule
  const lel = 8000;   // Lower Earnings Limit
  const uel = 72000;  // Upper Earnings Limit
  const tierI  = Math.min(grossMonthly, lel) * 0.06;
  const tierII = grossMonthly > lel
    ? Math.min(grossMonthly - lel, uel - lel) * 0.06
    : 0;
  const nssf = tierI + tierII;

  // --- SHIF (effective October 2024) ---
  // Social Health Insurance Act 2023 — 2.75% of gross, minimum KES 300
  const shif = Math.max(grossMonthly * 0.0275, 300);

  // --- Affordable Housing Levy (effective March 2024) ---
  // Affordable Housing Act 2024 — 1.5% of gross, no cap
  const ahl = grossMonthly * 0.015;

  // --- Taxable Income ---
  // Kenya Tax Laws Amendment Act 2024 (27 Dec 2024):
  // NSSF + SHIF + AHL are all allowable deductions before taxable income
  const taxable = Math.max(grossMonthly - nssf - shif - ahl, 0);

  // --- Progressive PAYE bands (Finance Act 2023, effective 1 July 2023) ---
  const bands = [
    { limit: 24000,    rate: 0.10  },
    { limit: 8333,     rate: 0.25  },
    { limit: 467667,   rate: 0.30  },
    { limit: 300000,   rate: 0.325 },
    { limit: Infinity, rate: 0.35  },
  ];
  let remaining = taxable;
  let grossTax  = 0;
  for (const band of bands) {
    const chunk = Math.min(remaining, band.limit);
    grossTax  += chunk * band.rate;
    remaining -= chunk;
    if (remaining <= 0) break;
  }

  // --- Personal Relief ---
  // KES 2,400/month. SHIF relief and AHL relief both REPEALED Dec 2024.
  const personalRelief = 2400;
  const incomeTax = Math.max(grossTax - personalRelief, 0);

  // --- Totals ---
  const totalDeductions = nssf + shif + ahl + incomeTax;
  const netPay = grossMonthly - totalDeductions;

  return {
    grossMonthly,
    nssf:            Math.round(nssf            * 100) / 100,
    shif:            Math.round(shif            * 100) / 100,
    ahl:             Math.round(ahl             * 100) / 100,
    taxableIncome:   Math.round(taxable         * 100) / 100,
    grossTax:        Math.round(grossTax        * 100) / 100,
    personalRelief,
    incomeTax:       Math.round(incomeTax       * 100) / 100,
    totalDeductions: Math.round(totalDeductions * 100) / 100,
    netPay:          Math.round(netPay          * 100) / 100,
  };
}

module.exports = { computePAYE };
