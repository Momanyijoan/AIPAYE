"""
ingest_tax_corpus.py
Populates the Neo4j knowledge graph with all Kenyan tax law nodes
and relationships needed for PAYE queries.

Run AFTER schema.py:
    python ingest_tax_corpus.py

All rates are verified against official sources as of January 2026.
Update this file whenever a new Finance Act or Tax Amendment is published.
"""

import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()

URI      = os.environ["NEO4J_URI"]
USER     = os.environ["NEO4J_USER"]
PASSWORD = os.environ["NEO4J_PASSWORD"]

# ─── Source data ───────────────────────────────────────────────────────────

LEGAL_SOURCES = [
    {
        "title": "Income Tax Act Cap 470",
        "section": "Section 5",
        "year": 1974,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=CAP.%20470",
    },
    {
        "title": "Finance Act 2023",
        "section": "Section 3",
        "year": 2023,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%204%20of%202023",
    },
    {
        "title": "Finance Act 2024",
        "section": "Section 4",
        "year": 2024,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%20006%20of%202024",
    },
    {
        "title": "Kenya Tax Laws Amendment Act 2024",
        "section": "Section 2",
        "year": 2024,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%2041%20of%202024",
    },
    {
        "title": "NSSF Act 2013",
        "section": "Third Schedule",
        "year": 2013,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%2045%20of%202013",
    },
    {
        "title": "Affordable Housing Act 2024",
        "section": "Section 7",
        "year": 2024,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%205%20of%202024",
    },
    {
        "title": "Social Health Insurance Act 2023",
        "section": "Section 26",
        "year": 2023,
        "url": "https://kenyalaw.org/lex/actview.xql?actid=No.%2013%20of%202023",
    },
]

TAX_CONCEPTS = [
    {
        "name": "PAYE",
        "description": "Pay As You Earn — progressive income tax on employment income",
        "effectiveDate": "2023-07-01",
        "mandated_by": "Income Tax Act Cap 470",
        "amended_by": "Finance Act 2023",
    },
    {
        "name": "NSSF",
        "description": "National Social Security Fund — pension contribution (Phase 3)",
        "effectiveDate": "2025-02-01",
        "mandated_by": "NSSF Act 2013",
        "lel": 8000,
        "uel": 72000,
        "rate": 0.06,
        "maxEmployee": 4320,
    },
    {
        "name": "SHIF",
        "description": "Social Health Insurance Fund — replaces NHIF from October 2024",
        "effectiveDate": "2024-10-01",
        "mandated_by": "Social Health Insurance Act 2023",
        "rate": 0.0275,
        "minimum": 300,
        "unit": "monthly",
    },
    {
        "name": "AHL",
        "description": "Affordable Housing Levy — 1.5% of gross monthly salary",
        "effectiveDate": "2024-03-01",
        "mandated_by": "Affordable Housing Act 2024",
        "rate": 0.015,
        "unit": "monthly",
    },
]

PAYE_BANDS = [
    {"lower": 0,      "upper": 24000,   "rate": 0.10,  "currency": "KES", "period": "monthly"},
    {"lower": 24001,  "upper": 32333,   "rate": 0.25,  "currency": "KES", "period": "monthly"},
    {"lower": 32334,  "upper": 500000,  "rate": 0.30,  "currency": "KES", "period": "monthly"},
    {"lower": 500001, "upper": 800000,  "rate": 0.325, "currency": "KES", "period": "monthly"},
    {"lower": 800001, "upper": None,    "rate": 0.35,  "currency": "KES", "period": "monthly"},
]

RELIEFS = [
    {
        "name": "Personal Relief",
        "monthlyAmount": 2400,
        "annualAmount": 28800,
        "eligibility": "All resident individual taxpayers",
        "governed_by": "Income Tax Act Cap 470",
        "note": "Only relief remaining — SHIF relief and AHL relief repealed by Kenya Tax Laws Amendment Act 2024 (27 Dec 2024)",
    },
]

DEDUCTIONS = [
    {
        "name": "NSSF Deduction",
        "isAllowable": True,
        "effectiveDate": "2024-12-27",
        "note": "Always been allowable against taxable income",
    },
    {
        "name": "SHIF Deduction",
        "isAllowable": True,
        "effectiveDate": "2024-12-27",
        "note": "Made allowable by Kenya Tax Laws Amendment Act 2024",
    },
    {
        "name": "AHL Deduction",
        "isAllowable": True,
        "effectiveDate": "2024-12-27",
        "note": "Made allowable by Kenya Tax Laws Amendment Act 2024",
    },
]


# ─── Ingestion functions ───────────────────────────────────────────────────

def ingest_legal_sources(tx):
    for src in LEGAL_SOURCES:
        tx.run("""
            MERGE (l:LegalSource {title: $title})
            SET l.section = $section,
                l.year    = $year,
                l.url     = $url
        """, **src)
    print(f"  Ingested {len(LEGAL_SOURCES)} LegalSource nodes")


def ingest_tax_concepts(tx):
    for concept in TAX_CONCEPTS:
        tx.run("""
            MERGE (t:TaxConcept {name: $name})
            SET t.description   = $description,
                t.effectiveDate = $effectiveDate
        """, name=concept["name"],
             description=concept["description"],
             effectiveDate=concept["effectiveDate"])

        # MANDATED_BY relationship
        if "mandated_by" in concept:
            tx.run("""
                MATCH (t:TaxConcept {name: $tname})
                MATCH (l:LegalSource {title: $ltitle})
                MERGE (t)-[:MANDATED_BY]->(l)
            """, tname=concept["name"], ltitle=concept["mandated_by"])

        # AMENDED_BY relationship
        if "amended_by" in concept:
            tx.run("""
                MATCH (t:TaxConcept {name: $tname})
                MATCH (l:LegalSource {title: $ltitle})
                MERGE (t)-[:AMENDED_BY]->(l)
            """, tname=concept["name"], ltitle=concept["amended_by"])

    print(f"  Ingested {len(TAX_CONCEPTS)} TaxConcept nodes")


def ingest_paye_bands(tx):
    for band in PAYE_BANDS:
        upper = band["upper"] if band["upper"] is not None else 999999999
        tx.run("""
            MERGE (b:IncomeBand {lower: $lower, upper: $upper})
            SET b.rate     = $rate,
                b.currency = $currency,
                b.period   = $period
            WITH b
            MATCH (p:TaxConcept {name: 'PAYE'})
            MERGE (p)-[:HAS_BAND]->(b)
            WITH b
            MATCH (l:LegalSource {title: 'Finance Act 2023'})
            MERGE (b)-[:GOVERNED_BY]->(l)
        """, lower=band["lower"], upper=upper, rate=band["rate"],
             currency=band["currency"], period=band["period"])
    print(f"  Ingested {len(PAYE_BANDS)} IncomeBand nodes for PAYE")


def ingest_reliefs(tx):
    for relief in RELIEFS:
        tx.run("""
            MERGE (r:Relief {name: $name})
            SET r.monthlyAmount = $monthlyAmount,
                r.annualAmount  = $annualAmount,
                r.eligibility   = $eligibility,
                r.note          = $note
            WITH r
            MATCH (l:LegalSource {title: $governed_by})
            MERGE (r)-[:GOVERNED_BY]->(l)
        """, name=relief["name"],
             monthlyAmount=relief["monthlyAmount"],
             annualAmount=relief["annualAmount"],
             eligibility=relief["eligibility"],
             note=relief["note"],
             governed_by=relief["governed_by"])
    print(f"  Ingested {len(RELIEFS)} Relief nodes")


def ingest_deductions(tx):
    for ded in DEDUCTIONS:
        tx.run("""
            MERGE (d:Deduction {name: $name})
            SET d.isAllowable   = $isAllowable,
                d.effectiveDate = $effectiveDate,
                d.note          = $note
            WITH d
            MATCH (l:LegalSource {title: 'Kenya Tax Laws Amendment Act 2024'})
            MERGE (d)-[:GOVERNED_BY]->(l)
            WITH d
            MATCH (t:TaxConcept {name: 'PAYE'})
            MERGE (t)-[:ALLOWS_DEDUCTION]->(d)
        """, name=ded["name"],
             isAllowable=ded["isAllowable"],
             effectiveDate=ded["effectiveDate"],
             note=ded["note"])
    print(f"  Ingested {len(DEDUCTIONS)} Deduction nodes")


def ingest_nssf_bands(tx):
    """NSSF Phase 3 tiers stored as IncomeBand nodes linked to NSSF TaxConcept."""
    nssf_tiers = [
        {"lower": 0,    "upper": 8000,  "rate": 0.06, "label": "Tier I  (LEL)"},
        {"lower": 8001, "upper": 72000, "rate": 0.06, "label": "Tier II (LEL to UEL)"},
    ]
    for tier in nssf_tiers:
        tx.run("""
            MERGE (b:IncomeBand {lower: $lower, upper: $upper})
            SET b.rate     = $rate,
                b.currency = 'KES',
                b.period   = 'monthly',
                b.label    = $label
            WITH b
            MATCH (n:TaxConcept {name: 'NSSF'})
            MERGE (n)-[:HAS_BAND]->(b)
            WITH b
            MATCH (l:LegalSource {title: 'NSSF Act 2013'})
            MERGE (b)-[:GOVERNED_BY]->(l)
        """, lower=tier["lower"], upper=tier["upper"],
             rate=tier["rate"], label=tier["label"])
    print("  Ingested NSSF Tier I and Tier II bands")


# ─── Main ──────────────────────────────────────────────────────────────────

def main():
    driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
    try:
        driver.verify_connectivity()
        print("Connected to Neo4j AuraDB.\n")

        with driver.session() as session:
            print("Ingesting LegalSource nodes...")
            session.execute_write(ingest_legal_sources)

            print("Ingesting TaxConcept nodes...")
            session.execute_write(ingest_tax_concepts)

            print("Ingesting PAYE IncomeBand nodes...")
            session.execute_write(ingest_paye_bands)

            print("Ingesting NSSF tier bands...")
            session.execute_write(ingest_nssf_bands)

            print("Ingesting Relief nodes...")
            session.execute_write(ingest_reliefs)

            print("Ingesting Deduction nodes...")
            session.execute_write(ingest_deductions)

        print("\nIngestion complete. Run verify_graph.py to confirm correctness.")
    finally:
        driver.close()


if __name__ == "__main__":
    main()
