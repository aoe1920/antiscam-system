"""Smoke checks against the fixed isolated loopback Backend; no Production URL option."""
from __future__ import annotations
import argparse,json,urllib.parse,urllib.request
from local_env_guard import docker_guard,API_PORT
from import_local_qa import data,SMOKE_VALUES
from prepare_local_dataset import sample
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**k): raise RuntimeError('Redirect refused')
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
def req(path,body=None):
    if not path.startswith('/') or path.startswith('//'): raise ValueError('Only fixed local API path')
    r=urllib.request.Request(f'http://127.0.0.1:{API_PORT}'+path,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json'})
    with opener.open(r,timeout=20) as response:
        if response.status!=200: raise RuntimeError('Non-200')
        return json.load(response)
def main():
    a=argparse.ArgumentParser()
    a.add_argument('--dataset',choices=['baseline','full'],default='full')
    a.add_argument('--expect-synthetic-smoke',action='store_true')
    a.add_argument('--show-values',action='store_true',help='Display local QA sample inputs without calling API')
    a.add_argument('--show-synthetic-values',action='store_true',help='Print only synthetic fixtures; never display historical identifiers')
    args=a.parse_args(); raw,p,graph,q=data(args.dataset)
    byid={n['node_id']:n for n in graph['nodes']}
    # A historical phone and bank with a direct compatible edge, preferentially from appended rows.
    candidates={}
    for typ in ['PhoneNumber','BankAccount','Domain']:
        v=next(n for n in reversed(graph['nodes']) if n['node_type']==typ)
        candidates[typ]={'node_id':v['node_id'],'value':v['properties']['value']}
    qr=next(x for x in sample('vietqr')['samples'] if x['expected_valid'] and x['qr_payload'].startswith('000201'))
    if args.show_values or args.show_synthetic_values:
        fixtures={'synthetic_bank_smoke_by_depth':SMOKE_VALUES,'vietqr_fixture':{'id':qr['id'],'payload':qr['qr_payload']},'safe_url_format_fixture':'https://qa-smoke.invalid/'}
        if args.show_values and not args.show_synthetic_values: fixtures['historical_graph_inputs']=candidates
        print(json.dumps(fixtures,ensure_ascii=False,indent=2)); return
    docker_guard()
    health=req('/keepalive?db=true')
    assert health.get('postgres')=='awake' and health.get('neo4j')=='awake',f'DB not both awake: {health}'
    results=[]
    for typ,row in candidates.items():
        res=req('/api/v1/graph/entity-tree?'+urllib.parse.urlencode({'entity_value':row['value'],'max_depth':1}))
        el=res['data']['elements']
        # Real historical evidence is staged only; never expose operational relationship edges.
        assert len(el['edges'])==0
        assert not any(x['data'].get('is_violation') for x in el['nodes'])
        results.append({'check':'historical_graph_'+typ,'node_id':row['node_id'],'nodes':len(el['nodes']),'edges':len(el['edges']),'pass':True})
    for typ,etype in [('PhoneNumber','phone_number'),('BankAccount','bank_account')]:
        res=req('/api/v1/verify/entity',{'entity_type':etype,'value':candidates[typ]['value'],'channel':'WEB'})['data']
        assert res['risk_level']=='SAFE' and res['graph_depth']==0 and res['credit_score']==100 and res['penalties']['graph_penalty']==0
        results.append({'check':'historical_'+etype+'_not_auto_blacklisted','risk_level':res['risk_level'],'pass':True})
    u=req('/api/v1/verify/url',{'url':'https://qa-smoke.invalid/','simulate_external_failure':True})
    assert u.get('success') is True
    results.append({'check':'URL_format_and_fallback','pass':True})
    qrres=req('/api/v1/verify/vietqr',{'qr_payload':qr['qr_payload']})
    # API response differs from the raw parser. Preserve full semantics in QA runtime report.
    assert qrres.get('success') is True
    assert qrres['data']['bank_bin']==qr['expected']['bank_bin'] and qrres['data']['account_number']==qr['expected']['account_number']
    results.append({'check':'valid_QR_API','qa_id':qr['id'],'pass':True})
    if args.expect_synthetic_smoke:
        for depth,value in SMOKE_VALUES.items():
            expected={'risk_level':'CRITICAL','graph_depth':depth,'credit_score':{1:15,2:56,3:68}[depth],'graph_penalty':{1:100,2:80,3:50}[depth],'community_penalty':60,'trigger_sos':True}
            try:
                res=req('/api/v1/verify/entity',{'entity_type':'bank_account','value':value,'channel':'WEB'})['data']
                actual={k:res.get(k) for k in ('risk_level','graph_depth','credit_score','trigger_sos')}
                actual.update({k:res.get('penalties',{}).get(k) for k in ('graph_penalty','community_penalty')})
                gr=req('/api/v1/graph/entity-tree?'+urllib.parse.urlencode({'entity_value':value,'max_depth':3}))
                elements=gr['data']['elements']
                graph_ok='Neo4j' in gr['message'] and len(elements['edges'])>=depth and any(n['data']['type']=='ScamReport' and n['data']['is_violation'] for n in elements['nodes'])
                results.append({'check':'synthetic_score_depth_'+str(depth),'expected':expected,'actual':actual,'graph_pass':graph_ok,'pass':actual==expected and graph_ok,'do_not_trigger_sos':True})
            except Exception as exc:
                results.append({'check':'synthetic_score_depth_'+str(depth),'expected':expected,'error_type':type(exc).__name__,'pass':False,'do_not_trigger_sos':True})
    all_ok=all(r['pass'] for r in results)
    print(json.dumps({'status':'LOCAL_API_SMOKE_PASS' if all_ok else 'LOCAL_API_SMOKE_FAIL','health':health,'checks':results,'browser_ui':'NOT_TESTED_BY_SCRIPT'},ensure_ascii=False,indent=2))
    if not all_ok: raise SystemExit(1)
if __name__=='__main__': main()
