"""Offline ASGI contract exercise: original backend classes/routes, synthetic DB/lookup/cache adapters.
Never imports the application bootstrap, reads .env, opens a socket, or sends SOS.
The graph adapter models the query's documented semantics; it is NOT Neo4j/Cypher execution.
"""
from __future__ import annotations
import ast, collections as C, json, re, sys, types, typing, socket
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI, APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from prepare_local_dataset import ROOT, QA, D, N, sample, load, dump, sha
from import_local_qa import SMOKE_VALUES
sys.path.insert(0,str(ROOT))
from backend.app.schemas.verification import *
from backend.app.services.vision_service import VisionService, imagehash
from backend.app.services.nlp_service import NLPService
R=QA/'reports/historical'
B=ROOT/'backend/app'
def extract(path, names, ns):
    tree=ast.parse(path.read_text(encoding='utf8'))
    selected=[n for n in tree.body if isinstance(n,(ast.ClassDef,ast.FunctionDef,ast.AsyncFunctionDef)) and n.name in names]
    assert {n.name for n in selected}==set(names)
    exec(compile(ast.Module(body=selected,type_ignores=[]),str(path),'exec'),ns)
def no_network(*a,**k): raise AssertionError('Network denied by QA harness')
class Store:
    @staticmethod
    def find_blacklisted_entity(value): return None
    @staticmethod
    def get_system_configs(): return {}
    @staticmethod
    def find_bank_by_bin(value): return None
    @staticmethod
    def fetch_approved_phashes(): return []
class Cache:
    values={}
    @classmethod
    def get(cls,k): return k in cls.values, cls.values.get(k)
    @classmethod
    def set(cls,k,v,**kwargs): cls.values[k]=v
    @classmethod
    def invalidate(cls,*keys):
        for k in keys: cls.values.pop(k,None)
class Lookup:
    history=[]
    @classmethod
    def save(cls,**kwargs): cls.history.append(kwargs)
class Node(dict):
    def __init__(self,key,label,**props):
        super().__init__(props);self.element_id=key;self.labels=[label]
class Rel:
    def __init__(self,key,a,b,typ):
        self.element_id=key;self.start_node=a;self.end_node=b;self.type=typ
class Result(list):
    def single(self): return self[0] if self else None
class Driver:
    def __init__(self):
        self.nodes=[];self.rels=[];self.queries=[]
    def add(self,key,label,**props):
        t=Node(key,label,**props);self.nodes.append(t);return t
    def edge(self,a,b,typ):
        self.rels.append(Rel(str(len(self.rels)),a,b,typ))
    def session(self,**kwargs):return self
    def __enter__(self):return self
    def __exit__(self,*args):return False
    def run(self,q,**params):
        self.queries.append(q)
        shortest='shortestPath' in q
        if shortest:
            assert 'status: \'APPROVED\'' in q and '*1..3' in q
            maxd=3; v=params['value']
            allowed=set(re.search(r'\[:([^*]+)\*1\.\.3\]',q).group(1).split('|'))
        else:
            assert 'relationships(path)' in q and 'nodes(path)' in q
            maxd=int(re.search(r'\*1\.\.(\d+)',q).group(1));v=params['val'];allowed=None
        starts=[n for n in self.nodes if any(n.get(k)==v for k in ('value','phone','account_number')) and (not shortest or n.labels[0] in ('PhoneNumber','BankAccount','SocialProfile','Domain'))]
        hits=[];records=[]
        for start in starts:
            queue=C.deque([(start,[start],[])])
            while queue:
                n,path,edges=queue.popleft()
                if edges:
                    if shortest and n.labels==['ScamReport'] and n.get('status')=='APPROVED':
                        hits.append((len(edges),n.get('title')))
                    if not shortest: records.append({'start':start,'pnodes':path,'rels':edges})
                if len(edges)==maxd:continue
                for r in self.rels:
                    if allowed is not None and r.type not in allowed:continue
                    other=r.end_node if r.start_node is n else r.start_node if r.end_node is n else None
                    if other is not None and all(other is not x for x in path):queue.append((other,path+[other],edges+[r]))
            if not shortest and not any(x['start'] is start for x in records):records.append({'start':start,'pnodes':None,'rels':None})
        if shortest:
            return Result([dict(zip(('depth','reason'),min(hits)))]) if hits else Result([{'depth':None,'reason':None}] if starts else [])
        return Result(records[:50])
def build_client(driver):
    # Only definitions from original files, exact executable AST including decorators; no app startup.
    ns={**vars(typing),**globals(),'settings':types.SimpleNamespace(NEO4J_DATABASE=''),'HotLookupCache':Cache,'SupabasePgStore':Store,'LookupRepository':Lookup,'OutboxSyncService':types.SimpleNamespace(APPROVED_PHASHES=[])}
    extract(B/'services/repositories.py',['ConfigRepository'],ns)
    extract(B/'services/graph_service.py',['GraphService'],ns)
    extract(B/'services/scoring_service.py',['ScoringService'],ns)
    extract(B/'services/verification_service.py',['VerificationService'],ns)
    ns['get_neo4j_driver']=lambda:driver
    ns['router']=APIRouter(prefix='/api/v1/verify')
    extract(B/'api/v1/endpoints/verification.py',['VerifyEntityContractRequest','VietQRContractRequest','get_verification_service','verify_entity','verify_vietqr','verify_qr_image','verify_image_phash'],ns)
    app=FastAPI();app.include_router(ns['router'])
    ns['router']=APIRouter(prefix='/api/v1/graph');ns['SUBGRAPH_CACHE']={}
    # graph endpoint has local import of config, handled by stub below
    extract(B/'api/v1/endpoints/graph.py',['get_entity_tree'],ns);app.include_router(ns['router'])
    return TestClient(app,raise_server_exceptions=False),ns
def main():
    fake_pg=types.ModuleType('backend.app.core.pg_store');fake_pg.SupabasePgStore=Store
    fake_cfg=types.ModuleType('backend.app.core.config');fake_cfg.settings=types.SimpleNamespace(NEO4J_DATABASE='')
    driver=Driver(); report=driver.add('report','ScamReport',title='[QA SYNTHETIC] approved fixture',status='APPROVED')
    values={**SMOKE_VALUES,4:'0000000000000000003'}
    prev=report
    for depth,value in values.items():
        n=driver.add('depth'+str(depth),'BankAccount',account_number=value,value=value,bank_code='970422')
        driver.edge(prev,n,'TARGETS_ACCOUNT' if depth==1 else 'MONEY_FLOW');prev=n
    pending=driver.add('pending','ScamReport',title='[QA SYNTHETIC] pending fixture',status='PENDING')
    p=driver.add('pending-target','BankAccount',value='0000000000000000004');driver.edge(pending,p,'TARGETS_ACCOUNT')
    # Equal digit identity, different entity type/bank; synthetic, not actual account/phone.
    c='0000000000'; phone=driver.add('collision-phone','PhoneNumber',phone=c);acc=driver.add('collision-bank','BankAccount',account_number=c,bank_code='970422')
    driver.edge(report,acc,'TARGETS_ACCOUNT')
    with patch.dict(sys.modules,{'backend.app.core.pg_store':fake_pg,'backend.app.core.config':fake_cfg}), patch('socket.create_connection',no_network),patch('socket.socket.connect',no_network):
        client,ns=build_client(driver); checks=[]
        def verify(case,value,typ='bank_account',bank=None,score=100,level='SAFE',depth=0,g=0,community=0,sos=False):
            body={'entity_type':typ,'value':value,'channel':'QA_OFFLINE'}
            if bank:body['bank_code']=bank
            resp=client.post('/api/v1/verify/entity',json=body)
            result=resp.json()['data'] if resp.status_code==200 else {}
            actual={k:result.get(k) for k in ('credit_score','risk_level','graph_depth','trigger_sos','entity_type')}
            actual['graph_penalty']=result.get('penalties',{}).get('graph_penalty')
            actual['community_penalty']=result.get('penalties',{}).get('community_penalty')
            expected={'credit_score':score,'risk_level':level,'graph_depth':depth,'trigger_sos':sos,'entity_type':typ,'graph_penalty':g,'community_penalty':community}
            graph=client.get('/api/v1/graph/entity-tree',params={'entity_value':value,'max_depth':3})
            elements=graph.json()['data']['elements'] if graph.status_code==200 else {}
            checks.append({'id':case,'http_status':resp.status_code,'expected':expected,'actual':actual,'pass':actual==expected,'graph_http':graph.status_code,'graph_edges':len(elements.get('edges',[])),'graph_violation_nodes':sum(n['data']['is_violation'] for n in elements.get('nodes',[]))})
        verify('UNKNOWN','0000000000000000005')
        verify('APPROVED_1',values[1],score=15,level='CRITICAL',depth=1,g=100,community=60,sos=True)
        verify('APPROVED_2',values[2],score=56,level='CRITICAL',depth=2,g=80,community=60,sos=True)
        verify('APPROVED_3',values[3],score=68,level='CRITICAL',depth=3,g=50,community=60,sos=True)
        verify('APPROVED_4',values[4])
        verify('PENDING_ONLY',p['value'])
        verify('PHONE_VS_BANK_COLLISION',c,'phone_number')
        verify('BANK_CODE_COLLISION',c,bank='970418')
        verify('DOMAIN_TYPE_CONTRACT','qa-smoke.invalid','domain')
        # Same value formatted with separators; original service does not canonicalize graph lookup.
        verify('FORMATTED_ACCOUNT',values[1][:9]+' '+values[1][9:],score=15,level='CRITICAL',depth=1,g=100,community=60,sos=True)
        qr=[]
        for row in sample('vietqr')['samples']:
            res=client.post('/api/v1/verify/vietqr',json={'qr_payload':row['qr_payload']})
            expected=200 if row['expected_valid'] else 400
            qr.append({'id':row['id'],'expected_http':expected,'actual_http':res.status_code,'pass':res.status_code==expected})
        qr_images=[]
        manifest=load(R/'ai3_qr_decode_batch12.json')
        # image names are matched by source archive manifest, not guessed file paths
        assets={p.name:p for p in (N/'ai3_batch12/images/qr').glob('*.png')}
        addon=[json.loads(l)['record'] for l in (QA/'datasets/vn_three_tier/qr_synthetic_test_only.jsonl').read_text(encoding='utf8').splitlines() if l.strip()]
        for row in addon:
            name=Path(row['image_path']).name if 'image_path' in row else Path(row['image_file']).name
            f=assets[name]; expected=400 if row['valid_status']=='UNDECODABLE' else 200
            res=client.post('/api/v1/verify/qr-image',files={'image':(f.name,f.read_bytes(),'image/png')})
            valid_ok=res.status_code==400 if expected==400 else res.status_code==200 and res.json()['data']['is_valid']==row['expected_valid']
            qr_images.append({'id':row['sample_id'],'expected_http':expected,'actual_http':res.status_code,'pass':res.status_code==expected and valid_ok})
        ph=[]
        for f in sorted((D/'images').glob('*.png')):
            expected=413 if f.stat().st_size>VisionService.MAX_IMAGE_BYTES else 200
            res=client.post('/api/v1/verify/image-phash',files={'image':(f.name,f.read_bytes(),'image/png')})
            valid=res.status_code==413 if expected==413 else res.status_code==200 and re.fullmatch('[a-f0-9]{16}',res.json()['data']['calculated_phash']) and not res.json()['data']['is_duplicate_scam_image']
            ph.append({'id':f.name,'expected_http':expected,'actual_http':res.status_code,'pass':bool(res.status_code==expected and valid)})
        for name,body,expected in [('EMPTY',b'',400),('CORRUPT',b'not an image',400)]:
            res=client.post('/api/v1/verify/qr-image',files={'image':(name+'.png',body,'image/png')})
            qr_images.append({'id':name,'expected_http':expected,'actual_http':res.status_code,'pass':res.status_code==expected})
        client.close()
    def summarize(rows):return {'count':len(rows),'pass':sum(x['pass'] for x in rows),'fail':sum(not x['pass'] for x in rows),'http_counts':dict(C.Counter(str(x.get('actual_http',x.get('http_status'))) for x in rows)),'rows':rows}
    out={'scope':'OFFLINE_ASGI_REAL_ROUTE_DEFINITIONS_WITH_SYNTHETIC_ADAPTERS_NOT_LIVE_DB','db':'NOT_RUN','web_android':'NOT_RUN','production_writes':0,'network_disabled':True,'lookup_history_adapter_rows':len(Lookup.history),'phash_algorithm':'imagehash.phash' if imagehash is not None else 'FALLBACK_NOT_PHASH','scoring':summarize(checks),'vietqr_http':summarize(qr),'qr_image_http':summarize(qr_images),'phash_http':summarize(ph)}
    dump(R/'contract_runtime_batch13.json',out)
    print(json.dumps({k:{a:b for a,b in v.items() if a!='rows'} if isinstance(v,dict) else v for k,v in out.items()},indent=2))
if __name__=='__main__':main()
