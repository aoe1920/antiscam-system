from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Query
from backend.app.core.database import get_neo4j_driver
from backend.app.services.graph_service import GraphService
from backend.app.services.repositories import OutboxSyncService
from backend.app.services.report_entities import entities_of

router = APIRouter(prefix="/graph", tags=["Graph"])

SUBGRAPH_CACHE: Dict[str, Dict[str, List[Dict[str, Any]]]] = {}


def _label(node_type: str, value: Any, incident_type: Optional[str]) -> str:
    """The graph is public: a report shows its kind of scam, not what the reporter wrote."""
    if node_type == "ScamReport":
        kind = GraphService.INCIDENT_LABELS.get(incident_type or "")
        return f"Tố cáo đã duyệt ({kind})" if kind else "Tố cáo đã duyệt"
    return "Ảnh bằng chứng" if node_type == "ImageHash" else str(value)


def _element(node_id: str, node_type: str, label: str, is_violation: bool) -> Dict[str, Any]:
    return {"data": {"id": node_id, "label": label, "value": label, "type": node_type, "is_violation": is_violation}}


def _approved_here(value: str, max_depth: int) -> Optional[Dict[str, List[Dict[str, Any]]]]:
    """The reports approved since this server started, for when Neo4j gives no answer."""
    links = []
    nodes: Dict[str, Dict[str, Any]] = {}
    for item in list(OutboxSyncService.OUTBOX_QUEUE.values()):
        report = item["payload"]
        if item["type"] != "REPORT_APPROVAL" or report.get("status") != "APPROVED":
            continue
        report_node = f"report_{len(nodes)}"
        nodes[report_node] = _element(
            report_node, "ScamReport", _label("ScamReport", None, report.get("incident_type")), True
        )
        for entity_type, entity_value in entities_of(report):
            node_type, relation = OutboxSyncService.GRAPH_TARGETS.get(entity_type, ("BankAccount", "TARGETS_ACCOUNT"))
            nodes[f"node_{entity_value}"] = _element(f"node_{entity_value}", node_type, entity_value, True)
            links.append((report_node, f"node_{entity_value}", relation))
        if report.get("evidence_phash"):
            image_node = f"image_{report['evidence_phash']}"
            nodes[image_node] = _element(image_node, "ImageHash", _label("ImageHash", None, None), False)
            links.append((report_node, image_node, "CONTAINS_IMAGE"))

    reached = {f"node_{value}"}
    if not reached & nodes.keys():
        return None
    for _ in range(max_depth):
        reached |= {end for link in links if reached & {link[0], link[1]} for end in link[:2]}
    names = {node: f"n{index}" for index, node in enumerate(n for n in nodes if n in reached)}
    return {
        "nodes": [{"data": {**nodes[node]["data"], "id": name}} for node, name in names.items()],
        "edges": [
            {"data": {"id": f"e{index}", "source": names[start], "target": names[end], "label": relation}}
            for index, (start, end, relation) in enumerate(links)
            if start in names and end in names
        ],
    }


@router.get("/entity-tree", summary="Lấy cây đồ thị liên kết Cytoscape.js cho thực thể")
def get_entity_tree(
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
                OPTIONAL MATCH path = (start)-[:{GraphService.RISK_RELATIONS}*1..{max_depth}]-(neighbor)
                WHERE {GraphService.TRUSTED_NODES}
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
                            label_text = _label(
                                ntype,
                                node.get("phone") or node.get("account_number") or node.get("value") or nid,
                                node.get("incident_type"),
                            )
                            is_viol = bool(
                                node.get("status") == "APPROVED"
                                or node.get("risk_level") in ("CRITICAL", "HIGH_RISK")
                                or node.get("is_verified")
                            )
                            nodes_map[nid] = _element(nid, ntype, label_text, is_viol)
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

    if val in SUBGRAPH_CACHE:
        return {
            "success": True,
            "data": {"elements": SUBGRAPH_CACHE[val]},
            "message": "Truy vấn đồ thị thành công",
        }

    remembered = _approved_here(val, max_depth)
    if remembered is not None:
        return {
            "success": True,
            "data": {"elements": remembered},
            "message": "Truy vấn đồ thị thành công",
        }

    entity_type = "PhoneNumber" if val.startswith("0") and len(val) in (10, 11) else "BankAccount"
    is_bad = val in GraphService.OFFLINE_REGISTRY
    fallback_elements = {"nodes": [_element(f"node_{val}", entity_type, val, is_bad)], "edges": []}
    return {
        "success": True,
        "data": {"elements": fallback_elements},
        "message": "Truy vấn đồ thị hoàn tất",
    }
