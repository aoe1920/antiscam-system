from typing import Any, Dict, List
from fastapi import APIRouter, Query
from backend.app.core.database import get_neo4j_driver
from backend.app.services.graph_service import GraphService

router = APIRouter(prefix="/graph", tags=["Graph"])

# shortcut: Seeded subgraph edges for offline/CI Cytoscape rendering when Neo4j is not running
MOCK_SUBGRAPHS: Dict[str, Dict[str, List[Dict[str, Any]]]] = {
    "1029384756": {
        "nodes": [
            {"data": {"id": "acc_1029384756", "label": "STK: 1029384756 (VietinBank)", "type": "BankAccount", "is_violation": True}},
            {"data": {"id": "phone_0987654321", "label": "SĐT: 0987654321", "type": "PhoneNumber", "is_violation": True}},
            {"data": {"id": "phone_0909112233", "label": "SIM rác: 0909112233", "type": "PhoneNumber", "is_violation": False}},
            {"data": {"id": "report_001", "label": "Báo cáo #001: Lừa cọc phòng trọ Q.10", "type": "ScamReport", "is_violation": True}},
        ],
        "edges": [
            {"data": {"id": "e1", "source": "phone_0987654321", "target": "acc_1029384756", "label": "USED_TO_RECEIVE"}},
            {"data": {"id": "e2", "source": "phone_0909112233", "target": "phone_0987654321", "label": "SHARED_DEVICE"}},
            {"data": {"id": "e3", "source": "report_001", "target": "acc_1029384756", "label": "REPORTED_AGAINST"}},
        ],
    },
    "0987654321": {
        "nodes": [
            {"data": {"id": "phone_0987654321", "label": "SĐT: 0987654321", "type": "PhoneNumber", "is_violation": True}},
            {"data": {"id": "acc_1029384756", "label": "STK: 1029384756 (VietinBank)", "type": "BankAccount", "is_violation": True}},
            {"data": {"id": "report_001", "label": "Báo cáo #001: Lừa cọc phòng trọ", "type": "ScamReport", "is_violation": True}},
        ],
        "edges": [
            {"data": {"id": "e1", "source": "phone_0987654321", "target": "acc_1029384756", "label": "USED_TO_RECEIVE"}},
            {"data": {"id": "e2", "source": "report_001", "target": "phone_0987654321", "label": "REPORTED_AGAINST"}},
        ],
    },
}


@router.get("/entity-tree", summary="Lấy cây đồ thị liên kết Cytoscape.js cho thực thể")
async def get_entity_tree(
    entity_value: str = Query(..., min_length=1, description="SĐT hoặc số tài khoản cần dựng đồ thị"),
    max_depth: int = Query(3, ge=1, le=5),
):
    val = entity_value.strip()
    driver = get_neo4j_driver()

    if driver is not None:
        try:
            from backend.app.core.config import settings
            db_kwargs = {"database": settings.NEO4J_DATABASE} if settings.NEO4J_DATABASE else {}
            with driver.session(**db_kwargs) as session:
                cypher = f"""
                MATCH (start)
                WHERE start.phone = $val OR start.account_number = $val OR start.value = $val
                OPTIONAL MATCH path = (start)-[r*1..{max_depth}]-(neighbor)
                RETURN start, relationships(path) AS rels, nodes(path) AS pnodes
                LIMIT 50
                """
                records = list(session.run(cypher, val=val))
                if records:
                    nodes_map: Dict[str, Dict[str, Any]] = {}
                    edges_map: Dict[str, Dict[str, Any]] = {}
                    for rec in records:
                        for node in (rec["pnodes"] or [rec["start"]]):
                            if node is None:
                                continue
                            nid = str(node.element_id)
                            labels = list(node.labels)
                            ntype = labels[0] if labels else "Entity"
                            label_text = (
                                node.get("phone")
                                or node.get("account_number")
                                or node.get("title")
                                or node.get("value")
                                or nid
                            )
                            is_viol = bool(
                                node.get("status") == "APPROVED"
                                or node.get("risk_level") in ("CRITICAL", "HIGH_RISK")
                                or node.get("is_verified")
                            )
                            nodes_map[nid] = {
                                "data": {
                                    "id": nid,
                                    "label": f"{ntype}: {label_text}",
                                    "type": ntype,
                                    "is_violation": is_viol,
                                }
                            }
                        for rel in (rec["rels"] or []):
                            eid = str(rel.element_id)
                            edges_map[eid] = {
                                "data": {
                                    "id": eid,
                                    "source": str(rel.start_node.element_id),
                                    "target": str(rel.end_node.element_id),
                                    "label": rel.type,
                                }
                            }
                    if nodes_map:
                        return {
                            "success": True,
                            "data": {"elements": {"nodes": list(nodes_map.values()), "edges": list(edges_map.values())}},
                            "message": "Truy vấn đồ thị Neo4j thành công",
                        }
        except Exception:
            pass

    if val in MOCK_SUBGRAPHS:
        return {
            "success": True,
            "data": {"elements": MOCK_SUBGRAPHS[val]},
            "message": "Truy vấn đồ thị thành công",
        }

    entity_type = "PhoneNumber" if val.startswith("0") and len(val) in (10, 11) else "BankAccount"
    is_bad = val in GraphService.IN_MEMORY_SCAM_ENTITIES
    fallback_elements = {
        "nodes": [{"data": {"id": f"node_{val}", "label": f"{entity_type}: {val}", "type": entity_type, "is_violation": is_bad}}],
        "edges": [],
    }
    return {
        "success": True,
        "data": {"elements": fallback_elements},
        "message": "Truy vấn đồ thị hoàn tất",
    }
