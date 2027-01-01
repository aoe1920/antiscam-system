import os
import sys
from pathlib import Path

try:
    from neo4j import GraphDatabase
except ImportError:
    print("Yêu cầu cài đặt neo4j: pip install neo4j")
    sys.exit(1)


def _load_env() -> dict:
    env = dict(os.environ)
    env_file = Path(".env")
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env.setdefault(k.strip(), v.strip())
    return env


def init_neo4j_schema(wipe_existing: bool = False) -> None:
    env = _load_env()
    uri = env.get("NEO4J_URI", "bolt://localhost:7687")
    user = env.get("NEO4J_USERNAME") or env.get("NEO4J_USER", "neo4j")
    password = env.get("NEO4J_PASSWORD", "")
    database = env.get("NEO4J_DATABASE") or None

    driver = GraphDatabase.driver(uri, auth=(user, password))
    driver.verify_connectivity()

    session_kwargs = {"database": database} if database else {}
    with driver.session(**session_kwargs) as session:
        if wipe_existing:
            session.run("MATCH (n) DETACH DELETE n")

        constraints = [
            "CREATE CONSTRAINT unique_phone_val IF NOT EXISTS FOR (p:PhoneNumber) REQUIRE p.value IS UNIQUE",
            "CREATE CONSTRAINT unique_bank_val IF NOT EXISTS FOR (b:BankAccount) REQUIRE b.value IS UNIQUE",
            "CREATE CONSTRAINT unique_social_val IF NOT EXISTS FOR (s:SocialProfile) REQUIRE s.value IS UNIQUE",
            "CREATE CONSTRAINT unique_domain_val IF NOT EXISTS FOR (d:Domain) REQUIRE d.value IS UNIQUE",
            "CREATE CONSTRAINT unique_imghash_val IF NOT EXISTS FOR (i:ImageHash) REQUIRE i.value IS UNIQUE",
            "CREATE CONSTRAINT unique_reporter_key IF NOT EXISTS FOR (p:Reporter) REQUIRE p.key IS UNIQUE",
            "CREATE CONSTRAINT unique_report_id IF NOT EXISTS FOR (r:ScamReport) REQUIRE r.report_id IS UNIQUE",
            "CREATE CONSTRAINT unique_user_id IF NOT EXISTS FOR (u:User) REQUIRE u.user_id IS UNIQUE",
            "CREATE INDEX idx_bank_acc_num IF NOT EXISTS FOR (b:BankAccount) ON (b.account_number)",
            "CREATE INDEX idx_phone_num IF NOT EXISTS FOR (p:PhoneNumber) ON (p.phone)",
        ]
        for stmt in constraints:
            session.run(stmt)

        total_nodes = session.run("MATCH (n) RETURN count(n) AS c").single()["c"]
        total_edges = session.run("MATCH ()-[r]->() RETURN count(r) AS c").single()["c"]

    driver.close()
    print(f"Neo4j schema ready -> nodes: {total_nodes}, edges: {total_edges}")


if __name__ == "__main__":
    init_neo4j_schema(wipe_existing="--wipe" in sys.argv)
