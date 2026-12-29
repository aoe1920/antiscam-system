from pathlib import Path
import json,hashlib
root=Path(__file__).parent/'datasets/vn_three_tier'
m=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
for name,meta in m['files'].items():
 p=root/name
 assert p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest()==meta['sha256'],name
 with p.open(encoding='utf-8') as f:
  rows=[json.loads(line) for line in f if line.strip()]
 assert len(rows)==m['counts'][name],name
 if name!='A_approved_web_iocs.jsonl':
  assert all(r.get('release_approved') is not True for r in rows),name
assert (root/'A_approved_web_iocs.jsonl').stat().st_size==0
nodes={r['node_id'] for r in (json.loads(x) for x in (root/'graph_nodes_synthetic_test_only.jsonl').open(encoding='utf-8'))}
for line in (root/'graph_edges_synthetic_test_only.jsonl').open(encoding='utf-8'):
 e=json.loads(line)
 assert e['source_node_id'] in nodes and e['target_node_id'] in nodes
print('QA addon validation: PASS; counts=',m['counts'])
print('Release-approved IOC: 0; PA04 human gold: NOT VERIFIED')
