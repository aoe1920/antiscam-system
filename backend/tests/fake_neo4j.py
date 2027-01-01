import re
from collections import deque
from contextlib import contextmanager
from types import SimpleNamespace


class _Node(dict):
    def __init__(self, element_id, label, **properties):
        super().__init__(properties)
        self.element_id = element_id
        self.label = label
        self.labels = frozenset([label])


class FakeNeo4j:
    """A small graph that answers the statements this backend sends.

    Labels, relationship types, the step limit and the filters are read from the Cypher text,
    so a query that loses one of them gives a different answer here too.
    """

    TARGETS = {"PhoneNumber", "BankAccount", "SocialProfile", "Domain"}

    def __init__(self):
        self.up = True
        self.nodes = {}
        self.edges = []
        self.statements = []

    def node(self, label, value, **properties):
        name = {"ScamReport": "report_id", "Reporter": "key"}.get(label, "value")
        found = self.nodes.setdefault((label, value), _Node(f"{label}:{value}", label, **{name: value}))
        found.update(properties)
        return found

    def link(self, start, relation, end):
        if (start, relation, end) not in self.edges:
            self.edges.append((start, relation, end))

    def of(self, label):
        return [node for node in self.nodes.values() if node.label == label]

    def count(self):
        return len(self.nodes), len(self.edges)

    def neighbours(self, node):
        for start, relation, end in self.edges:
            if start is node:
                yield relation, end, (start, relation, end)
            elif end is node:
                yield relation, start, (start, relation, end)

    @contextmanager
    def session(self, **_):
        if not self.up:
            raise ConnectionError("lost")
        yield self

    def run(self, cypher, **params):
        if not self.up:
            raise ConnectionError("lost")
        text = " ".join(cypher.split())
        self.statements.append(text)
        rows = []
        if "DISPUTED_CLEARED" in text:
            self.nodes[("ScamReport", params["report_id"])]["status"] = "DISPUTED_CLEARED"
        elif "DELETE old" in text:
            self._drop(text, params["rows"])
        elif "MERGE (r:ScamReport" in text:
            self._approve(text, params["rows"])
        elif "shortestPath" in text:
            rows = self._shortest(text, params["value"])
        elif "AS pnodes" in text:
            rows = self._tree(text, params["val"])
        else:
            raise AssertionError(f"Unknown statement: {text}")
        return _Result(rows)

    def _approve(self, text, rows):
        label = re.search(r"MERGE \(e:(\w+) \{value: row\.val\}\)", text).group(1)
        relation = re.search(r"MERGE \(r\)-\[:(\w+)\]->\(e\)", text).group(1)
        image = re.search(r"FOREACH \((\w+) IN row\.(\w+) \| MERGE \(i:ImageHash \{value: \1\}\) MERGE \(r\)-\[:(\w+)\]->\(i\)\)", text)
        reporter = re.search(r"FOREACH \((\w+) IN row\.(\w+) \| MERGE \(p:Reporter \{key: \1\}\) MERGE \(p\)-\[:(\w+)\]->\(r\)\)", text)
        for row in rows:
            report = self.node(
                "ScamReport", row["report_id"], status="APPROVED", title=row["title"], incident_type=row["incident_type"]
            )
            self.link(report, relation, self.node(label, row["val"], risk_level="CRITICAL"))
            for value in row[image.group(2)] if image else ():
                self.link(report, image.group(3), self.node("ImageHash", value))
            for key in row[reporter.group(2)] if reporter else ():
                self.link(self.node("Reporter", key), reporter.group(3), report)

    def _drop(self, text, rows):
        relations = set(re.search(r"\[old:([A-Z_|]+)\]", text).group(1).split("|"))
        for row in rows:
            report = self.nodes.get(("ScamReport", row["report_id"]))
            self.edges = [
                edge
                for edge in self.edges
                if not (edge[0] is report and edge[1] in relations and edge[2]["value"] not in row["named"])
            ]

    def _walk(self, text, start):
        """Every simple path the query allows, shortest first."""
        relations, limit = re.search(r"\[(?:\w+)?:([A-Z_|]+)\*1\.\.(\d+)\]", text).groups()
        relations = set(relations.split("|"))
        skip_reporters = "NOT n:Reporter" in text
        only_approved = "NOT n:ScamReport OR n.status = 'APPROVED'" in text

        def allowed(node):
            if skip_reporters and node.label == "Reporter":
                return False
            return not only_approved or node.label != "ScamReport" or node.get("status") == "APPROVED"

        paths = deque([([start], [])])
        while paths:
            nodes, edges = paths.popleft()
            if edges:
                yield nodes, edges
            if len(edges) == int(limit):
                continue
            for relation, other, edge in self.neighbours(nodes[-1]):
                if relation in relations and allowed(other) and not any(other is seen for seen in nodes):
                    paths.append((nodes + [other], edges + [edge]))

    def _named(self, value):
        for node in self.nodes.values():
            if node.label in self.TARGETS and value in (node.get("value"), node.get("account_number"), node.get("phone")):
                return node
        return None

    def _shortest(self, text, value):
        target = self._named(value)
        if target is None:
            return []
        for nodes, edges in self._walk(text, target):
            if nodes[-1].label == "ScamReport" and nodes[-1].get("status") == "APPROVED":
                break
        else:
            nodes, edges = [], []
        direct = [o for _, o, _ in self.neighbours(target) if o.label == "ScamReport" and o.get("status") == "APPROVED"]
        return [
            {
                "depth": len(edges) or None,
                "reason": nodes[-1].get("title") if nodes else None,
                "nodes": [
                    {
                        "type": node.label,
                        "value": node.get("value") or node.get("phone") or node.get("account_number"),
                        "incident_type": node.get("incident_type"),
                    }
                    for node in nodes
                ],
                "relations": [relation for _, relation, _ in edges],
                "report_count": len(direct),
            }
        ]

    def _tree(self, text, value):
        start = self._named(value)
        if start is None:
            return []
        rows = [
            {
                "start": start,
                "pnodes": nodes,
                "rels": [
                    SimpleNamespace(element_id=f"{a.element_id}>{b.element_id}", start_node=a, end_node=b, type=relation)
                    for a, relation, b in edges
                ],
            }
            for nodes, edges in self._walk(text, start)
        ]
        return rows or [{"start": start, "pnodes": None, "rels": None}]


class _Result:
    def __init__(self, rows):
        self.rows = rows

    def __iter__(self):
        return iter(self.rows)

    def single(self):
        return self.rows[0] if self.rows else None

    def consume(self):
        return None
