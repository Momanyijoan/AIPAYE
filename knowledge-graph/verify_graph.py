"""
verify_graph.py
Runs test Cypher queries against the Neo4j knowledge graph to confirm
correctness of ingested data.

Run AFTER ingest_tax_corpus.py:
    python verify_graph.py

All expected values verified against official Kenya statutes (Jan 2026).
"""

import os
import sys
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()

URI      = os.environ["NEO4J_URI"]
USER     = os.environ["NEO4J_USER"]
PASSWORD = os.environ["NEO4J_PASSWORD"]

passed = 0
failed = 0


def check(label, result, expected):
    global passed, failed
    if result == expected:
        passed += 1
        print(f"  PASS [{label}]: {result}")
    else:
        failed += 1
        print(f"  FAIL [{label}]: expected {expected!r}, got {result!r}")


def run_tests(driver):
    with driver.session() as s:

        # 1. PAYE rate for income in the 10% band (KES 20,000 ≤ 24,000)
        r = s.run("""
            MATCH (p:TaxConcept {name:'PAYE'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower <= 20000 <= b.upper
            RETURN b.rate AS rate
        """).single()
        check("PAYE rate at KES 20,000", r["rate"], 0.10)

        # 2. PAYE rate for income in the 25% band (KES 32,000)
        r = s.run("""
            MATCH (p:TaxConcept {name:'PAYE'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower <= 32000 <= b.upper
            RETURN b.rate AS rate
        """).single()
        check("PAYE rate at KES 32,000", r["rate"], 0.25)

        # 3. PAYE rate for income in the 30% band (KES 100,000)
        r = s.run("""
            MATCH (p:TaxConcept {name:'PAYE'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower <= 100000 <= b.upper
            RETURN b.rate AS rate
        """).single()
        check("PAYE rate at KES 100,000", r["rate"], 0.30)

        # 4. PAYE rate for income in the 32.5% band (KES 700,000)
        r = s.run("""
            MATCH (p:TaxConcept {name:'PAYE'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower <= 700000 <= b.upper
            RETURN b.rate AS rate
        """).single()
        check("PAYE rate at KES 700,000", r["rate"], 0.325)

        # 5. NSSF Tier I rate
        r = s.run("""
            MATCH (n:TaxConcept {name:'NSSF'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower = 0
            RETURN b.rate AS rate
        """).single()
        check("NSSF Tier I rate (6%)", r["rate"], 0.06)

        # 6. NSSF Tier II upper limit (UEL)
        r = s.run("""
            MATCH (n:TaxConcept {name:'NSSF'})-[:HAS_BAND]->(b:IncomeBand)
            WHERE b.lower > 0
            RETURN b.upper AS uel
        """).single()
        check("NSSF UEL (KES 72,000)", r["uel"], 72000)

        # 7. NSSF max employee contribution = 6% * (72000-8000) + 6%*8000 = 4320
        r = s.run("""
            MATCH (n:TaxConcept {name:'NSSF'})-[:HAS_BAND]->(b:IncomeBand)
            RETURN sum(b.rate * (b.upper - b.lower)) AS maxContrib
        """).single()
        check("NSSF max contribution (KES 4,320)", round(r["maxContrib"], 2), 4320.0)

        # 8. SHIF rate
        r = s.run("""
            MATCH (t:TaxConcept {name:'SHIF'})
            RETURN t.rate AS rate
        """).single()
        check("SHIF rate (2.75%)", r["rate"], 0.0275)

        # 9. SHIF minimum
        r = s.run("""
            MATCH (t:TaxConcept {name:'SHIF'})
            RETURN t.minimum AS minimum
        """).single()
        check("SHIF minimum (KES 300)", r["minimum"], 300)

        # 10. AHL rate
        r = s.run("""
            MATCH (t:TaxConcept {name:'AHL'})
            RETURN t.rate AS rate
        """).single()
        check("AHL rate (1.5%)", r["rate"], 0.015)

        # 11. Act governing SHIF
        r = s.run("""
            MATCH (t:TaxConcept {name:'SHIF'})-[:MANDATED_BY]->(l:LegalSource)
            RETURN l.title AS title
        """).single()
        check("Act governing SHIF", r["title"], "Social Health Insurance Act 2023")

        # 12. Act governing AHL
        r = s.run("""
            MATCH (t:TaxConcept {name:'AHL'})-[:MANDATED_BY]->(l:LegalSource)
            RETURN l.title AS title
        """).single()
        check("Act governing AHL", r["title"], "Affordable Housing Act 2024")

        # 13. Personal relief amount
        r = s.run("""
            MATCH (r:Relief {name:'Personal Relief'})
            RETURN r.monthlyAmount AS amount
        """).single()
        check("Personal Relief (KES 2,400/month)", r["amount"], 2400)

        # 14. SHIF and AHL deductions are allowable (Dec 2024 amendment)
        r = s.run("""
            MATCH (d:Deduction)
            WHERE d.name IN ['SHIF Deduction', 'AHL Deduction']
            RETURN count(d) AS cnt, all(x IN collect(d.isAllowable) WHERE x = true) AS allAllowable
        """).single()
        check("SHIF and AHL deductions exist", r["cnt"], 2)
        check("SHIF and AHL deductions are allowable", r["allAllowable"], True)

        # 15. PAYE has exactly 5 income bands
        r = s.run("""
            MATCH (p:TaxConcept {name:'PAYE'})-[:HAS_BAND]->(b:IncomeBand)
            RETURN count(b) AS cnt
        """).single()
        check("PAYE has 5 income bands", r["cnt"], 5)

        # 16. All 7 LegalSource nodes exist
        r = s.run("MATCH (l:LegalSource) RETURN count(l) AS cnt").single()
        check("7 LegalSource nodes ingested", r["cnt"], 7)

    print(f"\n{'='*50}")
    print(f"RESULT: {passed}/{passed+failed} checks passed")
    if failed:
        print(f"FAILED: {failed} check(s)")
        sys.exit(1)
    else:
        print("ALL CHECKS PASSED ✓")


if __name__ == "__main__":
    driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
    try:
        driver.verify_connectivity()
        print("Connected to Neo4j AuraDB.\n")
        run_tests(driver)
    finally:
        driver.close()
