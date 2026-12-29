"""Dry-run, real SQLite staging and optional explicitly approved isolated Docker QA import.
Historical data never becomes APPROVED/blacklisted. No .env access or arbitrary DSN.
"""
from __future__ import annotations
import argparse, collections as C, json, re, sqlite3, sys
from pathlib import Path
from contextlib import closing
from prepare_local_dataset import QA,D,N,ROOT,load,sample,sha,build
from local_env_guard import docker_guard,DSN,NEO_URI,NEO_AUTH
BASE={'phone':211,'bank':278,'url':1671,'cases':50,'nodes':417,'edges':367}
SMOKE_VALUE='0000000000000000000'
SMOKE_REPORT='QA-SYNTHETIC-SMOKE-LOCAL-ONLY'
# Reserved QA mock strings; never copy real identifiers or use outside isolated QA.
SMOKE_VALUES={1:SMOKE_VALUE,2:'0000000000000000001',3:'0000000000000000002'}
SMOKE_NODE_IDS=[SMOKE_REPORT]+[SMOKE_REPORT+'-BANK-'+str(d) for d in SMOKE_VALUES]
SMOKE_EDGE_IDS=[SMOKE_REPORT+'-EDGE-'+str(d) for d in SMOKE_VALUES]

LABELS={'BankAccount','PhoneNumber','Domain','ScamReport'}
RELS={'TARGETS_ACCOUNT','TARGETS_PHONE','TARGETS_DOMAIN'}
def jsonstr(x): return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
def data(subset):
    q=load(N/'lookup_projection.json')
    # Reject stale or hand-edited projection and backend mismatch; regenerate deterministically in memory.
    if q!=build(): raise ValueError('Stale/edited projection. Run prepare_local_dataset.py and re-audit before import.')
    g=sample('graph')
    rows={k:sample(k) for k in ['phone','bank','url']}
    rows.update({k:g[k] for k in ['cases','nodes','edges']})
    if subset=='baseline':
        rows={k:v[:BASE[k]] for k,v in rows.items()}
    ref={k:{x.get('id',x.get('sample_id')) for x in rows[k]} for k in ['phone','bank','url']}
    p={k:[x for x in q[k] if x['id'] in ref[k]] for k in ['phone','bank','url']}
    node_ids={x['node_id'] for x in rows['nodes']}; edge_ids={x['edge_id'] for x in rows['edges']}
    graph={'nodes':[x for x in q['graph']['nodes'] if x['node_id'] in node_ids],
      'edges':[x for x in q['graph']['edges'] if x['edge_id'] in edge_ids]}
    used={x['source_node_id'] for x in graph['edges']}|{x['target_node_id'] for x in graph['edges']}
    graph['nodes']=[x for x in graph['nodes'] if x['node_id'] in used]
    ids={n['node_id'] for n in graph['nodes']}
    assert all(e['source_node_id'] in ids and e['target_node_id'] in ids and e['relation_type'] in RELS for e in graph['edges'])
    assert all(n['node_type'] in LABELS and n['properties'].get('production_approved') is False and n['properties'].get('status')!='APPROVED' for n in graph['nodes'])
    assert all(x['is_blacklisted'] is False for k in ('phone','bank') for x in p[k])
    assert all(x['is_active'] is False and x['threat_type'] is None for x in p['url'])
    assert not any(x['node_type']!='ScamReport' and x['properties'].get('value') in SMOKE_VALUES.values() for x in graph['nodes'])
    assert not any(x['account_number'] in SMOKE_VALUES.values() for x in rows['bank'])
    return rows,p,graph,q

def staging_rows(raw,p,q):
    id_fields={'phone':'id','bank':'id','url':'sample_id','cases':'case_id','nodes':'node_id','edges':'edge_id'}
    for k,rr in raw.items():
        for r in rr: yield k,str(r[id_fields[k]]),r
    for k, rr in p.items():
        for r in rr: yield 'normalized_'+k,r['id'],r
    caseids={r['case_id'] for r in raw['cases']}
    for r in q['cases']:
        if r['case_id'] in caseids: yield 'normalized_case',r['case_id'],r
    for k in ['text','ner_eval','vietqr']:
        d=sample(k)
        for group in ['samples','coverage_only_samples','pending_source_review_samples']:
            for r in d.get(group,[]): yield k+':'+group,r['id'],r
    for f in sorted((D/'images').glob('*.png')):
        yield 'image_file',f.name,{'sha256':sha(f),'bytes':f.stat().st_size,'relative_path':'samples/images/'+f.name,'approval':False}
    for f in sorted((QA/'datasets/vn_three_tier').glob('*.jsonl')):
        with f.open(encoding='utf-8-sig') as rd:
            for i,l in enumerate(rd,1):
                if l.strip():
                    r=json.loads(l); yield 'addon:'+f.stem,str(r.get('sample_id') or i),r

def summarize(raw,p,graph,records):
    return {'raw_counts':{k:len(v) for k,v in raw.items()},'graph_web_projection':{'nodes':len(graph['nodes']),'edges':len(graph['edges'])},'graph_held':{'nodes':len(raw['nodes'])-len(graph['nodes']),'edges':len(raw['edges'])-len(graph['edges'])},'bank_mapping':dict(C.Counter(x['mapping_status'] for x in p['bank'])),'staging_counts':dict(C.Counter(k for k,_,_ in records)),'staging_total':len(records),'production_approved':False,'public_malicious_domains_inserted':0,'operational_real_graph':{'nodes':0,'edges':0},'real_data_route':'STAGING_ONLY'}

def sqlite_stage(path,records):
    if path.exists(): raise FileExistsError('Refuse to overwrite existing SQLite file')
    path.parent.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect(path)) as con, con:
        con.execute('CREATE TABLE qa_rows (kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(kind,id))')
        con.executemany('INSERT INTO qa_rows VALUES (?,?,?)',((kind,k,jsonstr(r)) for kind,k,r in records))
        actual=dict(con.execute('SELECT kind,count(*) FROM qa_rows GROUP BY kind'))
        assert actual==dict(C.Counter(k for k,_,_ in records))
        assert con.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    return actual

def permitted_synthetic_snapshot(nodes,edges,smoke):
    def permitted(old,ids):
        return not old or (len(old)==len(ids) and {x['id'] for x in old}==set(ids) and all(x['synthetic'] is True and x['local'] is True and x['approved'] is False for x in old))
    return permitted(nodes,SMOKE_NODE_IDS) and permitted(edges,SMOKE_EDGE_IDS) and bool(nodes)==bool(edges) and (not nodes or smoke)

def apply_local(records,p,graph,smoke):
    docker_guard()
    import psycopg
    from neo4j import GraphDatabase
    with psycopg.connect(DSN,connect_timeout=5) as pg, GraphDatabase.driver(NEO_URI,auth=NEO_AUTH) as driver:
        with pg.cursor() as cur,driver.session(database='neo4j') as session:
            if cur.execute('SELECT current_database(),current_user').fetchone()!=('smartguard_qa_local','sg_qa_local'): raise RuntimeError('Unexpected local PostgreSQL database or user')
            # Never migrate/delete legacy exploratory graph. Require fresh volumes or exact synthetic fixture.
            old=session.run("MATCH (n) RETURN n.qa_node_id AS id,n.synthetic AS synthetic,n.qa_local_only AS local,n.production_approved AS approved").data()
            old_edges=session.run("MATCH ()-[r]->() RETURN r.qa_edge_id AS id,r.synthetic AS synthetic,r.qa_local_only AS local,r.production_approved AS approved").data()
            if not permitted_synthetic_snapshot(old,old_edges,smoke):
                raise RuntimeError('Legacy or foreign graph detected, or smoke mode differs; use fresh isolated QA volumes. No deletion or migration performed.')
            # Real evidence goes to a QA schema only, never public lookup/blacklist tables.
            for table in ('scam_reports','phone_numbers','bank_accounts','malicious_domains'):
                cur.execute('SELECT count(*) FROM '+table)
                if cur.fetchone()[0]: raise RuntimeError('Public '+table+' is nonempty; use fresh isolated QA volumes.')
            cur.execute('CREATE SCHEMA IF NOT EXISTS qa_local')
            cur.execute('CREATE TABLE IF NOT EXISTS qa_local.dataset_rows (kind text NOT NULL, id text NOT NULL, payload jsonb NOT NULL, PRIMARY KEY (kind,id))')
            cur.executemany('INSERT INTO qa_local.dataset_rows VALUES (%s,%s,%s::jsonb) ON CONFLICT (kind,id) DO UPDATE SET payload=EXCLUDED.payload',[(k,i,jsonstr(r)) for k,i,r in records])
            cur.execute("SELECT kind,count(*) FROM qa_local.dataset_rows GROUP BY kind")
            counts=dict(cur.fetchall())
            if counts!=dict(C.Counter(k for k,_,_ in records)): raise RuntimeError('Staging count differs; use a fresh store rather than deleting existing rows.')
            def put_graph(tx):
                if smoke:
                    tx.run("MERGE (s:ScamReport {qa_node_id:$id}) SET s.report_id=$id,s.title='[QA SYNTHETIC] Local scoring control',s.status='APPROVED',s.approved_at=datetime(),s.qa_local_only=true,s.synthetic=true,s.production_approved=false",id=SMOKE_REPORT).consume()
                    for depth,value in SMOKE_VALUES.items():
                        tx.run("MERGE (t:BankAccount {qa_node_id:$id}) SET t.value=$v,t.account_number=$v,t.qa_local_only=true,t.synthetic=true,t.production_approved=false,t.risk_level='UNKNOWN'",id=SMOKE_NODE_IDS[depth],v=value).consume()
                        relation='TARGETS_ACCOUNT' if depth==1 else 'MONEY_FLOW'
                        tx.run(f"MATCH (s {{qa_node_id:$src}}),(t {{qa_node_id:$dst}}) MERGE (s)-[r:{relation} {{qa_edge_id:$edge}}]->(t) SET r.qa_local_only=true,r.synthetic=true,r.production_approved=false",src=SMOKE_NODE_IDS[depth-1],dst=SMOKE_NODE_IDS[depth],edge=SMOKE_EDGE_IDS[depth-1]).consume()
                result={'nodes':tx.run('MATCH (n) RETURN count(n) AS c').single()['c'],'edges':tx.run('MATCH ()-[r]->() RETURN count(r) AS c').single()['c']}
                if result!=({'nodes':4,'edges':3} if smoke else {'nodes':0,'edges':0}): raise RuntimeError('Synthetic graph count mismatch; transaction rolled back.')
                return result
            gc=session.execute_write(put_graph)
            pg.commit() # Dedicated stores; not a distributed atomic transaction.
            return {'status':'LOCAL_IMPORT_COMPLETED','staging_counts':counts,'historical_graph_counts':{'nodes':0,'edges':0},'synthetic_graph_counts':gc,'synthetic_smoke':smoke,'production_approved':False}

def main():
    a=argparse.ArgumentParser(); a.add_argument('--dataset',choices=['baseline','full'],default='full')
    m=a.add_mutually_exclusive_group(required=True)
    m.add_argument('--dry-run',action='store_true'); m.add_argument('--sqlite-stage',type=Path); m.add_argument('--apply-local',action='store_true')
    a.add_argument('--synthetic-smoke',action='store_true'); a.add_argument('--confirm-isolated-local',action='store_true')
    args=a.parse_args()
    if args.synthetic_smoke and not args.apply_local: a.error('--synthetic-smoke is only for explicit local apply')
    raw,p,g,q=data(args.dataset); records=list(staging_rows(raw,p,q))
    keys={(k,i) for k,i,_ in records}
    if len(keys)!=len(records): raise ValueError('Duplicate staging key')
    plan=summarize(raw,p,g,records); plan['dataset']=args.dataset
    if args.dry_run: plan['status']='DRY_RUN_ONLY'
    elif args.sqlite_stage: plan['status']='SQLITE_STAGING_IMPORTED_NOT_SYSTEM_DB'; plan['sqlite_counts']=sqlite_stage(args.sqlite_stage,records)
    else:
        if not args.confirm_isolated_local: raise SystemExit('Explicit --confirm-isolated-local required; no write performed.')
        plan['local_result']=apply_local(records,p,g,args.synthetic_smoke)
        plan['status']='LOCAL_IMPORT_COMPLETED'
    print(json.dumps(plan,ensure_ascii=False,indent=2))
if __name__=='__main__': main()
