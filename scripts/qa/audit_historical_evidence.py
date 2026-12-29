"""Build sidecar review inventory from frozen QA sources. No IO to network/DB, no label promotion."""
from collections import Counter, defaultdict
import hashlib, json
from pathlib import Path
from prepare_local_dataset import QA, N, sample, load, dump, sha
R=QA/'reports/historical'
def build_audit():
    g=sample('graph'); cases={x['case_id']:x for x in g['cases']}; nodes={x['node_id']:x for x in g['nodes']}
    manual=load(R/'manual_edge_reviews.json')
    direct_rows=load(R/'direct_ioc_reviews.json')['rows'] if (R/'direct_ioc_reviews.json').is_file() else []
    direct={(r['dataset'],r['id']):r for r in direct_rows}
    assert len(direct)==len(direct_rows)
    consumed=set()
    edges={e['edge_id']:e for e in g['edges']}
    decisions={}
    for cid, group in manual['source_groups'].items():
        assert cases[cid]['source_url']==group['url']
        for eid, row in group['rows'].items():
            assert eid in edges and edges[eid]['source_node_id']==cid and edges[eid]['source_url']==group['url']
            assert len(row)==5 and row[1] in ('CONFIRMED','REPORTED') and row[2] in ('REVIEW_CANDIDATE','HOLD_COLLATERAL_RISK','HOLD_INVESTIGATION_ONLY','HOLD_COLLECTIVE_EVIDENCE','HOLD_SOURCE_AMBIGUITY','HOLD_CHANGED_CONTROL')
            assert row[2]!='REVIEW_CANDIDATE' or row[1]=='CONFIRMED'
            assert eid not in decisions
            decisions[eid]=(row,group)
    proj=load(N/'lookup_projection.json')
    compatible={e['edge_id'] for e in proj['graph']['edges']}
    bynode=defaultdict(list)
    erows=[]
    for e in g['edges']:
        eid=e['edge_id']; cid=e['source_node_id']; n=nodes[e['target_node_id']]
        r={'edge_id':eid,'case_id':cid,'node_id':n['node_id'],'node_type':n['node_type'],'source_url':e['source_url'],
           'source_date_raw':e.get('source_date'),'source_date_basis':cases[cid].get('source_date_basis'),
           'source_check_prior':cases[cid].get('source_check'),'source_lines_prior':e.get('source_lines'),
           'role_prior':e.get('evidence_role'),'data_type':e['data_type'],'historical_scam_status':'REPORTED',
           'entity_role':'UNADJUDICATED','current_threat_status':'UNKNOWN','review_status':'PENDING_SOURCE_ROLE_REVIEW',
           'reviewed_at':None,'source_lines_reviewed':None,'evidence_summary_reviewed':None,'incident_period':None,
           'graph_compatible':eid in compatible,'production_approved':False,'eligible_for_scoring':False,
           'publication_rights':'NOT_REVIEWED'}
        if eid in decisions:
            (role,hist,route,lines,summary), group=decisions[eid]
            r.update(entity_role=role,historical_scam_status=hist,review_status=route,reviewed_at=manual['reviewed_at'],
                     source_lines_reviewed=lines,evidence_summary_reviewed=summary,incident_period=group['incident_period'])
            if group.get('source_access_basis'): r['source_access_basis']=group['source_access_basis']
        bynode[n['node_id']].append(r); erows.append(r)
    # Never infer a role for unmatched legacy identifiers or extend a URL-path claim to a whole host.
    legacy=defaultdict(list)
    for n in g['nodes']:
        dr=n.get('dataset_ref',{})
        if dr.get('dataset') in ('phone_samples.json','bank_samples.json','url_samples.json') and dr.get('sample_id'):
            legacy[(dr['dataset'],dr['sample_id'])].append(n)
    irows=[]
    for kind,key in [('phone','id'),('bank','id'),('url','sample_id')]:
        for r in sample(kind):
            refs=[]
            explicit=r.get('graph_edge_id')
            if explicit:
                e=edges[explicit]; assert e['target_node_id']==r['graph_node_id']
                refs=[next(x for x in bynode[r['graph_node_id']] if x['edge_id']==explicit)]
            if not explicit:
                for n in legacy[(kind+'_samples.json',r[key])]:
                    p=n['properties']
                    identity=(kind=='phone' and p.get('value')==r.get('phone')) or (kind=='bank' and p.get('value')==r.get('account_number') and str(p.get('bank')).casefold()==str(r.get('bank')).casefold())
                    # The legacy URL reference is not enough to infer host equivalence or exact-path scope.
                    if identity:
                        for edge in bynode[n['node_id']]:
                            if edge['source_url'] == r['source_url']:
                                refs.append(edge)
            status='PENDING_SOURCE_ROLE_REVIEW'
            history='REPORTED'
            if kind=='url' and r.get('source_confirmation_status')=='SOURCE_DATASET_MATCHED':
                status='UPSTREAM_HISTORICAL_LABEL_ONLY'
            elif refs:
                states={(e['review_status'],e['historical_scam_status'],e['entity_role']) for e in refs}
                if len(states)==1: status,history,_=next(iter(states))
                else: status='HOLD_MULTIPLE_SOURCE_ROLES'
            role=refs[0]['entity_role'] if refs and len({e['entity_role'] for e in refs})==1 else 'UNADJUDICATED'
            direct_review=direct.get((kind,r[key]))
            if direct_review:
                # Standalone rows only. Never overwrite a graph-derived decision.
                assert not refs and status=='PENDING_SOURCE_ROLE_REVIEW' and kind in ('phone','bank')
                ident=[kind,r.get('phone') if kind=='phone' else r.get('account_number'),r.get('bank')]
                digest=hashlib.sha256(json.dumps(ident,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
                assert direct_review['identity_sha256']==digest and direct_review['source_url']==r['source_url']
                assert direct_review['historical_scam_status']=='REPORTED'
                assert direct_review['current_threat_status']=='UNKNOWN'
                assert direct_review['production_approved'] is False and direct_review['eligible_for_scoring'] is False
                assert direct_review['review_status'] in ('HOLD_INVESTIGATION_ONLY','HOLD_SOURCE_AMBIGUITY','HOLD_ALTERNATE_SOURCE_REVIEW')
                assert direct_review['locator'] and direct_review['evidence_summary']
                basis=direct_review['evidence_basis']
                assert basis in ('ORIGINAL_BODY_LINES','ORIGINAL_INDEXED_EXCERPT','ALTERNATE_OFFICIAL_SOURCE')
                assert (basis=='ALTERNATE_OFFICIAL_SOURCE')==(direct_review['review_status']=='HOLD_ALTERNATE_SOURCE_REVIEW')
                assert (direct_review['source_url']!=direct_review['evidence_url'])==(basis=='ALTERNATE_OFFICIAL_SOURCE')
                status=direct_review['review_status']; history='REPORTED';role=direct_review['entity_role']
                consumed.add((kind,r[key]))
            irows.append({'dataset':kind,'id':r[key],'graph_edge_refs':[x['edge_id'] for x in refs],'ref_basis':'EXPLICIT_EDGE' if explicit else ('LEGACY_ID_IDENTITY_SAME_SOURCE' if refs else 'UNMATCHED'),
                    'source_url':r['source_url'],'data_type':r.get('data_type','EXTERNAL_DATASET'),
                    'historical_scam_status':history,'entity_role':role,
                    'review_status':status,'current_threat_status':'UNKNOWN','production_approved':False,
                    'eligible_for_scoring':False,'source_date_raw':r.get('source_date',r.get('detected_at_source')),
                    'scope':r.get('scope'),'rights_status':r.get('rights_status',r.get('publication_rights','NOT_REVIEWED'))})
            if direct_review:
                irows[-1]['direct_source_review']={k:direct_review[k] for k in ('evidence_url','evidence_basis','locator','evidence_summary','reviewed_at','identity_sha256')}
    assert consumed==set(direct)
    groups=defaultdict(list)
    for e in erows: groups[e['case_id']].append(e)
    crows=[{'case_id':cid,'source_url':c['source_url'],'source_check_prior':c.get('source_check'),
            'edge_count':len(groups[cid]),'reviewed_edges':sum(e['reviewed_at'] is not None for e in groups[cid]),
            'review_status':'EDGE_ROLE_REVIEWED' if all(e['reviewed_at'] is not None for e in groups[cid]) else 'PENDING_EDGE_ROLE_REVIEW',
            'production_approved':False} for cid,c in cases.items()]
    assert len({r['edge_id'] for r in erows})==len(g['edges'])
    assert len({(r['dataset'],r['id']) for r in irows})==len(irows)
    return {'schema_version':'qa-historical-sidecar/1','scope':'Frozen input inventory, not a production approval or blacklist',
        'input_hashes':{f.name:sha(f) for f in sorted((QA/'samples').glob('*.json'))},
        'cases':crows,'edges':erows,'iocs':irows,
        'summary':{'cases':len(crows),'unique_case_source_urls':len({r['source_url'] for r in crows}),
          'case_review_states':dict(Counter(r['review_status'] for r in crows)),
          'edges':len(erows),'edge_review_states':dict(Counter(r['review_status'] for r in erows)),
          'edges_with_prior_line_ref':sum(bool(r['source_lines_prior']) for r in erows),
          'ioc_counts':dict(Counter(r['dataset'] for r in irows)),
          'ioc_review_states':dict(Counter(r['review_status'] for r in irows)),
          'production_approved':0,'scoring_enabled':0}}
def candidate_manifest(audit):
    p=load(N/'lookup_projection.json')
    node_states=defaultdict(set)
    for e in audit['edges']: node_states[e['node_id']].add(e['review_status'])
    banks={r['id']:r for r in p['bank']}
    byedge=defaultdict(list)
    for r in audit['iocs']:
        for eid in r['graph_edge_refs']: byedge[eid].append(r)
    candidates=[]
    for e in audit['edges']:
        if e['review_status']!='REVIEW_CANDIDATE': continue
        blockers=['AUTHORIZED_REVIEW_NOT_SIGNED','PUBLICATION_RIGHTS_NOT_REVIEWED','CURRENT_CONTROL_UNKNOWN']
        if not e['graph_compatible']: blockers.append('GRAPH_PROJECTION_HELD')
        if node_states[e['node_id']]!={'REVIEW_CANDIDATE'}: blockers.append('OTHER_EDGE_ROLE_REVIEW_REQUIRED')
        bs=[banks[r['id']]['mapping_status'] for r in byedge[e['edge_id']] if r['dataset']=='bank']
        if e['node_type']=='BankAccount' and (not bs or any(s!='SEED_REGEX_MATCH' for s in bs)):
            blockers.append('BANK_RUNTIME_MAPPING_REVIEW_REQUIRED')
        candidates.append({'edge_id':e['edge_id'],'case_id':e['case_id'],'node_id':e['node_id'],'node_type':e['node_type'],
            'source_url':e['source_url'],'source_lines_reviewed':e['source_lines_reviewed'],'incident_period':e['incident_period'],
            'entity_role':e['entity_role'],'graph_compatible':e['graph_compatible'],'bank_mapping_status':bs,'blockers':blockers,
            'historical_evidence_reviewed':True,'approval_state':'PENDING_AUTHORIZED_REVIEW','production_approved':False,'eligible_for_scoring':False})
    return {'schema':'qa-review-candidate-manifest/1','purpose':'Review queue only. Not importable approvals, not a blacklist.',
            'candidate_count':len(candidates),'approval_count':0,'candidates':candidates}
if __name__=='__main__':
    out=build_audit(); dump(R/'historical_evidence_inventory.json',out)
    dump(R/'candidate_manifest.json',candidate_manifest(out))
    print(out['summary'])
