"""
schema.py
Creates all Neo4j constraints and indexes for the AI PAYE Chatbot knowledge graph.

Run ONCE before ingest_tax_corpus.py:
    python schema.py

Requires: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD in .env
"""

import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()

URI      = os.environ["NEO4J_URI"]
USER     = os.environ["NEO4J_USER"]
PASSWORD = os.environ["NEO4J_PASSWORD"]


def create_schema(driver):
    with driver.session() as session:
        constraints = [
            # Uniqueness constraints
            "CREATE CONSTRAINT taxconcept_name IF NOT EXISTS FOR (t:TaxConcept) REQUIRE t.name IS UNIQUE",
            "CREATE CONSTRAINT legalsource_title IF NOT EXISTS FOR (l:LegalSource) REQUIRE l.title IS UNIQUE",
            "CREATE CONSTRAINT relief_name IF NOT EXISTS FOR (r:Relief) REQUIRE r.name IS UNIQUE",
            "CREATE CONSTRAINT deduction_name IF NOT EXISTS FOR (d:Deduction) REQUIRE d.name IS UNIQUE",
        ]
        indexes = [
            # Composite index for IncomeBand range queries
            "CREATE INDEX incomeband_range IF NOT EXISTS FOR (b:IncomeBand) ON (b.lower, b.upper)",
            # Index for legal source lookups by year
            "CREATE INDEX legalsource_year IF NOT EXISTS FOR (l:LegalSource) ON (l.year)",
        ]
        for stmt in constraints + indexes:
            session.run(stmt)
            print(f"  OK: {stmt[:70]}...")
    print("\nSchema created successfully.")


if __name__ == "__main__":
    driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
    try:
        driver.verify_connectivity()
        print("Connected to Neo4j AuraDB.\n")
        create_schema(driver)
    finally:
        driver.close()
