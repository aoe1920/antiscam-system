"""Deterministic QA projection on original source: no network, database or label promotion."""
from __future__ import annotations
import ast, collections as C, hashlib, json, re, typing, urllib.parse
from pathlib import Path

QA=Path(__file__).resolve().parent
ROOT=QA.parents[1]
D=QA/'samples'
N=QA/'normalized'
REPORTS=QA/'reports'
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def unique_pairs(pairs):
    out={}
    for k,v in pairs:
        if k in out: raise ValueError(f'Duplicate JSON key: {k}')
        out[k]=v
    return out
def load(path): return json.loads(path.read_text(encoding='utf-8-sig'),object_pairs_hook=unique_pairs)
def sample(name): return load(D/(name+'_samples.json'))
def dump(path,data): path.write_text(json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
def backend_url_normalizer():
    path=ROOT/'backend/app/services/url_service.py'
    tree=ast.parse(path.read_text(encoding='utf-8'))
    cls=next(x for x in tree.body if isinstance(x,ast.ClassDef) and x.name=='UrlService')
    cls.body=[x for x in cls.body if isinstance(x,ast.FunctionDef) and x.name in ('normalize_url','_decode_idn_domain')]
    ns={'re':re,'urllib':urllib,'Tuple':typing.Tuple,'List':typing.List,'Dict':typing.Dict,'Any':typing.Any}
    exec(compile(ast.fix_missing_locations(ast.Module(body=[cls],type_ignores=[])),str(path),'exec'),ns)
    return ns['UrlService'].normalize_url

def bank_catalog():
    path=ROOT/'backend/app/services/vision_service.py'
    t=ast.parse(path.read_text(encoding='utf-8')); c=next(x for x in t.body if isinstance(x,ast.ClassDef) and x.name=='VisionService')
    known=ast.literal_eval(next(x.value for x in c.body if isinstance(x,ast.Assign) and any(isinstance(a,ast.Name) and a.id=='KNOWN_BANKS' for a in x.targets)))
    lookup=C.defaultdict(list)
    for bin,name in known.items(): lookup[name.casefold()].append((bin,name))
    # Spelling aliases + documented legal-name continuity (Batch12 bank review).
    # Candidate BIN only: no current account ownership, routing, DB identity or approval inferred.
    aliases={'mb':'mbbank','shinhan':'shinhanbank','shinhan bank':'shinhanbank','bvbank':'vietcapitalbank','donga bank':'vikki'}
    seed={bin:(code,short,rx) for bin,code,short,rx in re.findall(r"\('(\d+)', '([^']+)', '([^']+)', '[^']+', '([^']+)', TRUE, TRUE\)",(ROOT/'scripts/init_postgres.py').read_text(encoding='utf-8'))}
    return lookup,aliases,seed

def build():
    normalize=backend_url_normalizer(); lookup,aliases,seed=bank_catalog()
    phone=sample('phone'); bank=sample('bank'); url=sample('url'); g=sample('graph')
    projection={'schema_version':'qa-local-projection/2','purpose':'LOCAL_QA_HISTORICAL_REFERENCE_ONLY','production_approved':False,
      'source_hashes':{p.name:sha(p) for p in D.glob('*.json')},
      'backend_hashes':{f:sha(ROOT/f) for f in ['backend/app/services/url_service.py','backend/app/services/vision_service.py','backend/app/services/graph_service.py','backend/init-db/01-init.sql','scripts/init_postgres.py','scripts/init_neo4j.py']}}
    projection['phone']=[]
    for r in phone:
        assert r['production_approved'] is False
        projection['phone'].append({'id':r['id'],'phone_number':r['phone'],'telecom_type':{'SERVICE':'HOTLINE'}.get(r['phone_type'],r['phone_type']),'source_phone_type':r['phone_type'],'risk_level':'UNKNOWN','is_blacklisted':False})
    projection['bank']=[]
    for r in bank:
        assert r['production_approved'] is False
        cand=lookup[aliases.get(r['bank'].casefold(),r['bank'].casefold())]
        bin,canon=cand[0] if len(cand)==1 else (None,None)
        se=seed.get(bin)
        status=('SEED_REGEX_MATCH' if re.fullmatch(se[2],r['account_number']) else 'SEED_REGEX_CONFLICT') if se else ('BACKEND_FALLBACK_BIN_CANDIDATE_NOT_DB' if bin else 'BANK_NAME_REVIEW_REQUIRED')
        projection['bank'].append({'id':r['id'],'account_number':r['account_number'],'source_bank_name':r['bank'],'backend_bank_name_candidate':canon,'bank_bin_candidate':bin,'bank_code_seed_candidate':se[0] if se else None,'mapping_status':status,'bank_id':None,'risk_level':'UNKNOWN','is_blacklisted':False})
    projection['url']=[]
    for r in url:
        assert r['production_approved'] is False
        d=normalize(r['url_normalized']); assert d['domain']
        projection['url'].append({'id':r['sample_id'],'lookup_url':d['normalized_url'],'lookup_domain':d['domain'],'source_url_value':r['url_normalized'],'source_domain':r['domain'],'scope':r.get('scope'),'scheme_unspecified':r.get('scheme_unspecified'),'label':r.get('label'),'threat_type':None,'is_active':False,'route':'STAGING_ONLY'})
    reviews=load(REPORTS/'source_recheck_20261229.json')
    by_case={c['case_id']:c for c in g['cases']}
    assert all(by_case[x['case_id']]['source_url']==x['url'] for x in reviews['publisher_overrides'])
    pub={x['case_id']:x for x in reviews['publisher_overrides']}
    projection['cases']=[{'case_id':c['case_id'],'source_publisher':pub.get(c['case_id'],{}).get('publisher',c.get('source')),'source_date':c.get('source_date'),'source_date_basis':c.get('source_date_basis'),'source_date_review':pub.get(c['case_id'],{}).get('date_basis'),'status':'REPORTED','production_approved':False} for c in g['cases']]
    # No inferred edges or widening from exact URL to Domain. Hold *both* sides of number-only bank collisions.
    values=C.defaultdict(list)
    for r in g['nodes']:
        if r['node_type']=='BankAccount': values[r['properties']['value']].append(r['node_id'])
    collisions={n for ids in values.values() if len(ids)>1 for n in ids}
    # Backend graph endpoint uses number/value without bank code. Also guard collisions involving
    # a phone vs bank value or a canonicalized domain. Keep source value, never merge distinct entities.
    values2=C.defaultdict(list)
    norm_domain={}
    for r in g['nodes']:
        p=r['properties']; typ=r['node_type']; val=p.get('value')
        if typ=='Domain':
            v=normalize(val)['domain']; norm_domain[r['node_id']]=v; values2[v].append(r['node_id'])
        elif typ in ('BankAccount','PhoneNumber'): values2[val].append(r['node_id'])
    ambiguous={n for ids in values2.values() if len(ids)>1 for n in ids}
    kept_nodes=[]; held={}; eligible_types={'ScamReport','PhoneNumber','BankAccount','Domain'}
    # Preserve the QA row id as identity in a dedicated graph; report id stays historical.
    for r in g['nodes']:
        nid=r['node_id']; typ=r['node_type']; p=r['properties']
        reason=[]
        if typ not in eligible_types: reason.append('UNSUPPORTED_EXACT_URL_NODE')
        if nid in collisions: reason.append('BANK_NUMBER_ONLY_CONSTRAINT')
        if nid in ambiguous and nid not in collisions: reason.append('NUMBER_OR_DOMAIN_LOOKUP_AMBIGUITY')
        if reason: held[nid]=reason; continue
        if typ=='ScamReport':
            assert p['status']=='REPORTED'
            props={'report_id':p['report_id'],'title':'[QA historical] '+p['title'],'status':'REPORTED','production_approved':False,'qa_local_only':True}
        else:
            props={'value':norm_domain.get(nid,p['value']),'risk_level':'UNKNOWN','is_verified':False,'production_approved':False,'qa_local_only':True}
            if typ=='BankAccount': props.update(account_number=p['account_number'],bank=p['bank'])
            if typ=='PhoneNumber': props.update(phone=p['phone'])
            if typ=='Domain': props.update(domain=norm_domain[nid])
        props['qa_node_id']=nid
        kept_nodes.append({'node_id':nid,'node_type':typ,'properties':props})
    allowed_rel={'TARGETS_ACCOUNT','TARGETS_PHONE','TARGETS_DOMAIN'}; kept_edges=[]; held_edges=[]
    for e in g['edges']:
        assert e['production_approved'] is False
        reasons=[]
        if e['relation_type'] not in allowed_rel: reasons.append('UNSUPPORTED_RELATION')
        if e['source_node_id'] in held or e['target_node_id'] in held: reasons.append('ENDPOINT_HELD')
        if reasons: held_edges.append({'edge_id':e['edge_id'],'reasons':reasons}); continue
        kept_edges.append({k:e[k] for k in ['edge_id','source_node_id','target_node_id','relation_type']})
    used={x['source_node_id'] for x in kept_edges}|{x['target_node_id'] for x in kept_edges}
    for n in kept_nodes:
        if n['node_id'] not in used: held[n['node_id']]=['NO_REMAINING_COMPATIBLE_EDGE']
    kept_nodes=[n for n in kept_nodes if n['node_id'] in used]
    projection['graph']={'nodes':kept_nodes,'edges':kept_edges,'held_nodes':[{'node_id':k,'reasons':v} for k,v in held.items()],'held_edges':held_edges}
    # Source references are not overwritten if the referenced legacy file is absent.
    projection['unresolved_legacy_refs']=[{'node_id':r['node_id'],'dataset_ref':r['dataset_ref']} for r in g['nodes'] if r.get('dataset_ref',{}).get('dataset')=='url_graph_additions.json']
    # Keep newly appended IOC links explicit, even if the original graph marks GRAPH_ONLY.
    projection['graph_ioc_refs']=[{'node_id':r['graph_node_id'],'case_id':r['case_id'],'edge_id':r['graph_edge_id'],'qa_id':r.get('id',r.get('sample_id')),'dataset':name} for name,rows in [('phone',phone),('bank',bank),('url',url)] for r in rows if r.get('graph_node_id')]
    return projection

if __name__=='__main__':
    N.mkdir(exist_ok=True)
    data=build(); dump(N/'lookup_projection.json', data)
    print(json.dumps({'phone':len(data['phone']),'bank_mapping':dict(C.Counter(x['mapping_status'] for x in data['bank'])),'url':len(data['url']),'graph_nodes':len(data['graph']['nodes']),'graph_edges':len(data['graph']['edges']),'held_nodes':len(data['graph']['held_nodes']),'held_edges':len(data['graph']['held_edges']),'status':'LOCAL_QA_PROJECTION_NOT_APPROVED_BLACKLIST'},ensure_ascii=False,indent=2))
