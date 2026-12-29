"""Read-only offline QA audit; no database, network, or promotion of historical labels."""
import ast, collections as C, hashlib, json, re, sys, typing, urllib.parse
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
D = ROOT / 'scripts/qa/samples'
def pairs(items):
    d={}
    for k,v in items:
        if k in d: raise ValueError('Duplicate JSON key: '+k)
        d[k]=v
    return d
def load(p): return json.loads(p.read_text(encoding='utf-8-sig'),object_pairs_hook=pairs)
def duplicates(seq): return sum(n-1 for n in C.Counter(seq).values())
def count(seq): return dict(C.Counter(seq))
def valid(v,p): return isinstance(v,str) and bool(re.fullmatch(p,v))
a={p.stem:load(p) for p in sorted(D.glob('*.json'))}
p,b,u,g,t,q,n=[a[x+'_samples'] if x!='ner_eval' else a['ner_eval_samples'] for x in ['phone','bank','url','graph','text','vietqr','ner_eval']]
r={'sha256':{f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in D.glob('*.json')}}
r['counts']={k:len(v) for k,v in [('phone',p),('bank',b),('url',u),('cases',g['cases']),('nodes',g['nodes']),('edges',g['edges']),('text',t['samples']),('ner',n['samples']),('qr',q['samples'])]}
r['duplicates']={}
for k,rows,fields in [('phone_id',p,['id']),('phone',p,['phone']),('bank_id',b,['id']),('bank_identity',b,['bank','account_number']),('url_id',u,['sample_id']),('url_key',u,['url_key']),('case_id',g['cases'],['case_id']),('node_id',g['nodes'],['node_id']),('edge_id',g['edges'],['edge_id']),('text_id',t['samples'],['id']),('ner_id',n['samples'],['id']),('qr_id',q['samples'],['id']),('qr_payload',q['samples'],['qr_payload'])]:
    r['duplicates'][k]={'extra':duplicates(tuple(x.get(f) for f in fields) for x in rows),'missing':sum(any(x.get(f) is None for f in fields) for x in rows)}
r['phone_invalid_ids']=[x['id'] for x in p if not valid(x['phone'],{'MOBILE':r'0[35789][0-9]{8}','LANDLINE':r'02[0-9]{9}','SERVICE':r'(?:1800|1900)[0-9]{4,6}'}.get(x['phone_type'],r'(?!)'))]
r['phone_enum_mapping_required']=[x['id'] for x in p if x['phone_type'] not in ('MOBILE','LANDLINE','VOIP','HOTLINE')]
r['bank_invalid_ids']=[x['id'] for x in b if not valid(x['account_number'],r'[0-9]{6,19}')]
sql=(ROOT/'scripts/init_postgres.py').read_text()
catalog={short:(code,regex) for _,code,short,regex in re.findall(r"\('(\d+)', '([^']+)', '([^']+)', '[^']+', '([^']+)', TRUE, TRUE\)",sql)}
aliases={'MB':'MBBank'}
r['bank_seed_catalog_missing_counts']=count(x['bank'] for x in b if aliases.get(x['bank'],x['bank']) not in catalog)
r['bank_seed_regex_mismatch_ids']=[x['id'] for x in b if aliases.get(x['bank'],x['bank']) in catalog and not valid(x['account_number'],catalog[aliases.get(x['bank'],x['bank'])][1])]
# Execute only the two pure normalization methods from original Backend source.
tree=ast.parse((ROOT/'backend/app/services/url_service.py').read_text())
cls=next(x for x in tree.body if isinstance(x,ast.ClassDef) and x.name=='UrlService')
cls.body=[x for x in cls.body if isinstance(x,ast.FunctionDef) and x.name in ('normalize_url','_decode_idn_domain')]
ns={'re':re,'urllib':urllib,'Tuple':typing.Tuple,'List':typing.List,'Dict':typing.Dict,'Any':typing.Any}
exec(compile(ast.fix_missing_locations(ast.Module(body=[cls],type_ignores=[])),'<pure original backend methods>','exec'),ns)
normalize=ns['UrlService'].normalize_url
url_errors=[]; url_changes=[]; domain_changes=[]; normalized=[]
for x in u:
    try:
        d=normalize(x['url_normalized'])
        if not d['domain']: raise ValueError('empty host')
        normalized.append(d['normalized_url'])
        if d['normalized_url']!=x['url_normalized']: url_changes.append(x['sample_id'])
        if d['domain']!=x['domain']: domain_changes.append(x['sample_id'])
    except Exception: url_errors.append(x['sample_id'])
r['url_backend_projection']={'invalid_ids':url_errors,'changed_url_ids':url_changes,'changed_domain_ids':domain_changes,'normalized_collision_extras':duplicates(normalized),'null_labels':sum(x.get('label') is None for x in u)}
nodes={x['node_id']:x for x in g['nodes']}; edges={x['edge_id']:x for x in g['edges']}
r['graph']={'node_types':count(x['node_type'] for x in nodes.values()),'relations':count(x['relation_type'] for x in edges.values()),'dangling_edge_ids':[k for k,x in edges.items() if x['source_node_id'] not in nodes or x['target_node_id'] not in nodes],'unsupported_node_ids':[k for k,x in nodes.items() if x['node_type']=='URL'],'unsupported_edge_ids':[k for k,x in edges.items() if x['relation_type']=='TARGETS_URL'],'report_status':count(x['properties'].get('status') for x in nodes.values() if x['node_type']=='ScamReport'),'missing_case_source_names':[x['case_id'] for x in g['cases'] if not x.get('source')]}
vals=C.defaultdict(list)
for k,x in nodes.items():
    if x['node_type']=='BankAccount': vals[x['properties']['value']].append(k)
r['graph']['bank_value_conflict_node_groups']=[v for v in vals.values() if len(v)>1]
r['graph']['case_edge_mismatches']=[]
for x in g['cases']:
    actual={e['target_node_id'] for e in edges.values() if e['source_node_id']==x['case_id']}
    # Report node ID can differ from case_id; use report_id property.
    report_ids={k for k,v in nodes.items() if v['node_type']=='ScamReport' and v['properties'].get('report_id')==x['case_id']}
    actual={e['target_node_id'] for e in edges.values() if e['source_node_id'] in report_ids}
    if actual!=set(x['indicator_node_ids']) or len(actual)!=x['indicator_count']: r['graph']['case_edge_mismatches'].append(x['case_id'])
r['graph']['new_row_link_mismatches']=[]
for rows in [p,b,u]:
    for x in rows:
        if 'graph_node_id' not in x: continue
        e=edges.get(x.get('graph_edge_id'),{})
        if x['graph_node_id'] not in nodes or e.get('target_node_id')!=x['graph_node_id'] or nodes.get(e.get('source_node_id'),{}).get('properties',{}).get('report_id')!=x.get('case_id'): r['graph']['new_row_link_mismatches'].append(x.get('id',x.get('sample_id')))
r['production_approved_counts']={k:sum(x.get('production_approved') is True for x in rows) for k,rows in [('phone',p),('bank',b),('url',u),('cases',g['cases']),('edges',g['edges'])]}
r['text_labels']=count(x['label'] for x in t['samples'])
r['qr_labels']=count(x['label'] for x in q['samples'])
r['images']={'count':len(list((D/'images').glob('*.png'))),'invalid':[],'duplicate_bytes':0}
hashes=[]
try: from PIL import Image
except ImportError: Image=None
r['images']['decoder']='Pillow.verify + load' if Image else 'PNG signature only'
for f in (D/'images').glob('*.png'):
    data=f.read_bytes(); hashes.append(hashlib.sha256(data).hexdigest())
    try:
        if not data.startswith(b'\x89PNG\r\n\x1a\n'): raise ValueError()
        if Image:
            with Image.open(f) as im: im.verify()
            with Image.open(f) as im: im.load()
    except Exception: r['images']['invalid'].append(f.name)
r['images']['duplicate_bytes']=duplicates(hashes)
r['qr_runtime']={'status':'NOT_RUN'}
try:
    sys.path.insert(0,str(ROOT))
    from backend.app.services.vision_service import VisionService
    mismatches=[]; fields=[]
    for x in q['samples']:
        v=VisionService.parse_vietqr_tlv(x['qr_payload'])
        if v.is_valid!=x['expected_valid']: mismatches.append(x['id'])
        elif v.is_valid:
            for k in ['bank_bin','account_number','amount','purpose']:
                if getattr(v,k)!=x['expected'][k]: fields.append([x['id'],k])
    r['qr_runtime']={'status':'PASS' if not mismatches and not fields else 'FAIL','validity_mismatch_ids':mismatches,'field_mismatches':fields,'bank_name':'NOT_TESTED (would resolve via DB)'}
except Exception as e: r['qr_runtime']={'status':'BLOCKED','error':type(e).__name__}
r['status']='STRUCTURAL_AUDIT_ONLY_NOT_IMPORT_APPROVAL'
print(json.dumps(r,ensure_ascii=False,indent=2))
