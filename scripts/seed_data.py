"""
Nạp tập dữ liệu đồ thị chuẩn 1.150 nút lên Neo4j / Neo4j AuraDB theo đúng đặc tả PA04 mục 2.4:
  - PhoneNumber:   300 nút
  - BankAccount:   300 nút
  - SocialProfile: 150 nút
  - Domain:         50 nút
  - ImageHash:     100 nút
  - ScamReport:    200 nút
  - User:           50 nút
Tổng cộng: 1.150 nút + mạng lưới liên kết đa bước (k = 1..3 hops) và đo độ trễ truy vấn (< 500 ms).
"""

import os
import sys
import time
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


def seed_neo4j_1150() -> None:
    env = _load_env()
    uri = env.get("NEO4J_URI", "bolt://localhost:7687")
    user = env.get("NEO4J_USERNAME") or env.get("NEO4J_USER", "neo4j")
    password = env.get("NEO4J_PASSWORD", "antiscam_neo4j_pass")
    database = env.get("NEO4J_DATABASE") or None

    print(f"Connecting to Neo4j: {uri} (user={user}, db={database or 'default'})...")
    driver = GraphDatabase.driver(uri, auth=(user, password))
    driver.verify_connectivity()

    session_kwargs = {"database": database} if database else {}
    with driver.session(**session_kwargs) as session:
        # 1. Constraints & Indexes cho tốc độ truy vấn < 500 ms
        constraints = [
            "CREATE CONSTRAINT unique_phone_val IF NOT EXISTS FOR (p:PhoneNumber) REQUIRE p.value IS UNIQUE",
            "CREATE CONSTRAINT unique_bank_val IF NOT EXISTS FOR (b:BankAccount) REQUIRE b.value IS UNIQUE",
            "CREATE CONSTRAINT unique_social_val IF NOT EXISTS FOR (s:SocialProfile) REQUIRE s.value IS UNIQUE",
            "CREATE CONSTRAINT unique_domain_val IF NOT EXISTS FOR (d:Domain) REQUIRE d.value IS UNIQUE",
            "CREATE CONSTRAINT unique_imghash_val IF NOT EXISTS FOR (i:ImageHash) REQUIRE i.value IS UNIQUE",
            "CREATE CONSTRAINT unique_report_id IF NOT EXISTS FOR (r:ScamReport) REQUIRE r.report_id IS UNIQUE",
            "CREATE CONSTRAINT unique_user_id IF NOT EXISTS FOR (u:User) REQUIRE u.user_id IS UNIQUE",
            "CREATE INDEX idx_bank_acc_num IF NOT EXISTS FOR (b:BankAccount) ON (b.account_number)",
            "CREATE INDEX idx_phone_num IF NOT EXISTS FOR (p:PhoneNumber) ON (p.phone)",
        ]
        for stmt in constraints:
            session.run(stmt)

        # Xóa dữ liệu cũ để đảm bảo tổng số nút chính xác 1.150 nút
        session.run("MATCH (n) DETACH DELETE n")

        # 2. Chuẩn bị chính xác 1.150 nút (PA04 mục 2.4)
        # 2a. 300 PhoneNumber (chứa các số trọng tâm của bộ kiểm thử)
        special_phones = [
            {"value": "0987654321", "phone": "0987654321", "carrier": "Viettel", "risk_level": "CRITICAL"},
            {"value": "0912345678", "phone": "0912345678", "carrier": "Mobifone", "risk_level": "CRITICAL"},
            {"value": "0909112233", "phone": "0909112233", "carrier": "Mobifone", "risk_level": "HIGH_RISK"},
            {"value": "0701234567", "phone": "0701234567", "carrier": "Vietnamobile", "risk_level": "CAUTION"},
            {"value": "0912999888", "phone": "0912999888", "carrier": "Vinaphone", "risk_level": "HIGH_RISK"},
        ]
        phones = list(special_phones)
        for i in range(len(special_phones), 300):
            num = f"0938{i:06d}"
            phones.append({
                "value": num,
                "phone": num,
                "carrier": ["Viettel", "Vinaphone", "Mobifone"][i % 3],
                "risk_level": "CRITICAL" if i < 90 else ("CAUTION" if i < 150 else "SAFE"),
            })

        # 2b. 300 BankAccount
        special_banks = [
            {"value": "970415:1029384756", "account_number": "1029384756", "bank_bin": "970415", "bank_name": "VietinBank", "risk_level": "CRITICAL"},
            {"value": "970422:9876543210", "account_number": "9876543210", "bank_bin": "970422", "bank_name": "MBBank", "risk_level": "CRITICAL"},
            {"value": "970407:1903678912", "account_number": "1903678912", "bank_bin": "970407", "bank_name": "Techcombank", "risk_level": "HIGH_RISK"},
            {"value": "970436:0987654321001", "account_number": "0987654321001", "bank_bin": "970436", "bank_name": "Vietcombank", "risk_level": "HIGH_RISK"},
        ]
        banks = list(special_banks)
        bins = [("970415", "VietinBank"), ("970422", "MBBank"), ("970436", "Vietcombank"), ("970407", "Techcombank"), ("970418", "BIDV")]
        for i in range(len(special_banks), 300):
            b_bin, b_name = bins[i % len(bins)]
            acc = f"1040{i:08d}"
            banks.append({
                "value": f"{b_bin}:{acc}",
                "account_number": acc,
                "bank_bin": b_bin,
                "bank_name": b_name,
                "risk_level": "CRITICAL" if i < 80 else "SAFE",
            })

        # 2c. 150 SocialProfile
        socials = [
            {"value": "https://facebook.com/phongtro_giare_q5", "platform": "FACEBOOK", "display_name": "Phòng Trọ Giá Rẻ Q.5"},
            {"value": "https://zalo.me/0987654321", "platform": "ZALO", "display_name": "Chủ Trọ Hoàng Anh"},
        ]
        for i in range(2, 150):
            plat = ["FACEBOOK", "ZALO", "TELEGRAM", "TIKTOK"][i % 4]
            socials.append({
                "value": f"https://social.smartguard.demo/{plat.lower()}/profile_{i:03d}",
                "platform": plat,
                "display_name": f"Tài khoản MXH #{i:03d}",
            })

        # 2d. 50 Domain
        special_domains = [
            {"value": "vietcombank-verify-login.com", "threat_type": "FAKE_BANK"},
            {"value": "bidv-ibanking-check.vn", "threat_type": "FAKE_BANK"},
            {"value": "dichvucong-capnhat-cccd.net", "threat_type": "PHISHING"},
            {"value": "shopee-nhiemvu-ctv.top", "threat_type": "SCAM_ECOMMERCE"},
        ]
        domains = list(special_domains)
        for i in range(len(special_domains), 50):
            domains.append({"value": f"scam-portal-{i:03d}.top", "threat_type": "PHISHING"})

        # 2e. 100 ImageHash
        images = [{"value": "a1b2c3d4e5f60718"}, {"value": "ffff0000aaaa5555"}, {"value": "1234567890abcdef"}]
        for i in range(3, 100):
            images.append({"value": f"{i + 100000:016x}"})

        # 2f. 200 ScamReport
        reports = [
            {"report_id": "rep_demo_001", "incident_type": "DEPOSIT_SCAM", "title": "Số điện thoại đã bị tố cáo trong vụ án lừa đảo cọc phòng trọ Q.10", "status": "APPROVED"},
            {"report_id": "rep_demo_002", "incident_type": "AUTHORITY_IMPERSONATION", "title": "Số điện thoại giả mạo cơ quan điều tra Bộ Công An", "status": "APPROVED"},
            {"report_id": "rep_demo_003", "incident_type": "TASK_SCAM", "title": "Tài khoản nhận tiền nhiệm vụ CTV Shopee lừa đảo", "status": "APPROVED"},
        ]
        types = ["DEPOSIT_SCAM", "TASK_SCAM", "AUTHORITY_IMPERSONATION", "PHISHING"]
        for i in range(3, 200):
            reports.append({
                "report_id": f"rep_seed_{i:04d}",
                "incident_type": types[i % 4],
                "title": f"Hồ sơ vi phạm đã kiểm chứng #{i:04d}",
                "status": "APPROVED",
            })

        # 2g. 50 User
        users = [{"user_id": f"usr_seed_{i:03d}", "role": "admin" if i == 0 else "user"} for i in range(50)]

        # 3. Nạp hàng loạt bằng UNWIND
        session.run("UNWIND $rows AS row CREATE (:PhoneNumber {value: row.value, phone: row.phone, carrier: row.carrier, risk_level: row.risk_level})", rows=phones)
        session.run("UNWIND $rows AS row CREATE (:BankAccount {value: row.value, account_number: row.account_number, bank_bin: row.bank_bin, bank_name: row.bank_name, risk_level: row.risk_level})", rows=banks)
        session.run("UNWIND $rows AS row CREATE (:SocialProfile {value: row.value, platform: row.platform, display_name: row.display_name})", rows=socials)
        session.run("UNWIND $rows AS row CREATE (:Domain {value: row.value, threat_type: row.threat_type})", rows=domains)
        session.run("UNWIND $rows AS row CREATE (:ImageHash {value: row.value})", rows=images)
        session.run("UNWIND $rows AS row CREATE (:ScamReport {report_id: row.report_id, incident_type: row.incident_type, title: row.title, status: row.status})", rows=reports)
        session.run("UNWIND $rows AS row CREATE (:User {user_id: row.user_id, role: row.role})", rows=users)

        # 4. Tạo các cạnh liên kết đường dây cốt lõi (1-hop, 2-hop, 3-hop khớp chính xác bộ kiểm thử)
        core_edges_cypher = """
        MATCH (r1:ScamReport {report_id: 'rep_demo_001'})
        MATCH (r2:ScamReport {report_id: 'rep_demo_002'})
        MATCH (r3:ScamReport {report_id: 'rep_demo_003'})
        MATCH (p1:PhoneNumber {value: '0987654321'})
        MATCH (p2:PhoneNumber {value: '0912345678'})
        MATCH (p_hop2:PhoneNumber {value: '0909112233'})
        MATCH (p_hop3:PhoneNumber {value: '0701234567'})
        MATCH (b1:BankAccount {account_number: '1029384756'})
        MATCH (b2:BankAccount {account_number: '9876543210'})
        MATCH (b_hop2:BankAccount {account_number: '1903678912'})
        MATCH (s1:SocialProfile {value: 'https://facebook.com/phongtro_giare_q5'})
        MATCH (img1:ImageHash {value: 'a1b2c3d4e5f60718'})
        MATCH (d1:Domain {value: 'vietcombank-verify-login.com'})
        MERGE (r1)-[:TARGETS_PHONE]->(p1)
        MERGE (r1)-[:TARGETS_ACCOUNT]->(b1)
        MERGE (r1)-[:TARGETS_PROFILE]->(s1)
        MERGE (r1)-[:CONTAINS_IMAGE]->(img1)
        MERGE (r2)-[:TARGETS_PHONE]->(p2)
        MERGE (r2)-[:TARGETS_DOMAIN]->(d1)
        MERGE (r3)-[:TARGETS_ACCOUNT]->(b2)
        MERGE (p1)-[:USED_TO_RECEIVE]->(b1)
        MERGE (s1)-[:USES_PHONE]->(p1)
        MERGE (s1)-[:USES_ACCOUNT]->(b1)
        MERGE (p_hop2)-[:SHARED_CONTACT]->(p1)
        MERGE (p_hop3)-[:SHARED_CONTACT]->(p_hop2)
        MERGE (b2)-[:MONEY_FLOW]->(b_hop2)
        """
        session.run(core_edges_cypher)

        # Tạo liên kết hàng loạt cho 197 báo cáo còn lại tạo mạng lưới 1.150 nút thực thụ
        bulk_edges = []
        for i in range(3, 200):
            bulk_edges.append({
                "rep": f"rep_seed_{i:04d}",
                "phone": phones[(i % 85) + 5]["value"],
                "acc": banks[(i % 75) + 4]["value"],
                "usr": users[i % 50]["user_id"],
                "img": images[i % 100]["value"],
            })
        session.run(
            """
            UNWIND $edges AS e
            MATCH (u:User {user_id: e.usr})
            MATCH (r:ScamReport {report_id: e.rep})
            MATCH (p:PhoneNumber {value: e.phone})
            MATCH (b:BankAccount {value: e.acc})
            MATCH (img:ImageHash {value: e.img})
            MERGE (u)-[:SUBMITS]->(r)
            MERGE (r)-[:TARGETS_PHONE]->(p)
            MERGE (r)-[:TARGETS_ACCOUNT]->(b)
            MERGE (r)-[:CONTAINS_IMAGE]->(img)
            MERGE (p)-[:USED_TO_RECEIVE]->(b)
            """,
            edges=bulk_edges,
        )

        # 5. Kiểm đếm số nút theo nhãn và benchmark truy vấn 3 bước (< 500 ms — NFR-1)
        counts = list(session.run("MATCH (n) RETURN labels(n)[0] AS label, count(n) AS cnt ORDER BY cnt DESC"))
        total_nodes = sum(r["cnt"] for r in counts)
        total_edges = session.run("MATCH ()-[r]->() RETURN count(r) AS c").single()["c"]

        t0 = time.perf_counter()
        hop_check = session.run(
            """
            MATCH (target:PhoneNumber {value: '0909112233'})
            OPTIONAL MATCH path = shortestPath((target)-[:TARGETS_ACCOUNT|TARGETS_PHONE|TARGETS_PROFILE|TARGETS_DOMAIN|CONTAINS_IMAGE|USES_ACCOUNT|USES_PHONE|USED_TO_RECEIVE|SHARED_CONTACT|MONEY_FLOW*1..3]-(scam:ScamReport {status: 'APPROVED'}))
            RETURN length(path) AS depth, scam.title AS reason
            ORDER BY depth LIMIT 1
            """
        ).single()
        latency_ms = (time.perf_counter() - t0) * 1000.0

    driver.close()
    print(f"SUCCESS! Total nodes on Neo4j AuraDB: {total_nodes} | Total edges: {total_edges}")
    for r in counts:
        print(f"  - {r['label']}: {r['cnt']}")
    print(f"3-Hop shortestPath check ('0909112233') -> depth={hop_check['depth']}, latency={latency_ms:.2f} ms (SLA < 500 ms)")


if __name__ == "__main__":
    seed_neo4j_1150()
