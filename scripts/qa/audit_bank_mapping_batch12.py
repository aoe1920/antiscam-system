"""Bank-name/BIN review against frozen seed and dated publisher evidence. No database writes."""
import collections as C
from prepare_local_dataset import QA,N,ROOT,load,sample,dump,bank_catalog,sha
R=QA/'reports/historical'
def review():
    ev=load(R/'bank_source_evidence_batch12.json')
    p=load(N/'lookup_projection.json')['bank']; raw={r['id']:r for r in sample('bank')}
    _,_,seed=bank_catalog()
    rows=[]; banks={}
    for r in p:
        src=raw[r['id']]; b=r['bank_bin_candidate']; name=src['bank']; n=len(src['account_number'])
        assert b in ev['directory']['codes'] and src['account_number']==r['account_number'] and r['bank_id'] is None
        snapshot=ev['directory']['ai3_revision_snapshot']['matched'][b]
        assert snapshot['code']==ev['directory']['codes'][b]
        status=r['mapping_status']
        old='BANK_NAME_REVIEW_REQUIRED' if name in ev['alias_evidence'] else status
        if status=='SEED_REGEX_MATCH': action='SEED_PATTERN_MATCH_NOT_ACCOUNT_VERIFICATION'
        elif status=='BACKEND_FALLBACK_BIN_CANDIDATE_NOT_DB': action='HOLD_DB_CATALOG_MISSING'
        elif status=='SEED_REGEX_CONFLICT':
            assert name in ev['format_evidence']; lengths=ev['format_evidence'][name]['supported_conflict_lengths']
            action='HOLD_SEED_REGEX_REVISION_BANK_FORMAT_SUPPORTED' if n in lengths else 'HOLD_ACCOUNT_FORMAT_SOURCE_REVIEW'
        else: raise AssertionError(status)
        if name in ev['alias_evidence']: assert b==ev['alias_evidence'][name]['bin']
        rows.append({'id':r['id'],'source_bank':name,'source_date':src.get('source_date'),'account_digit_length':n,'bin_candidate':b,'bank_code_candidate':ev['directory']['codes'][b],
                     'old_mapping_status':old,'new_mapping_status':status,'disposition':action,'alias_source':ev['alias_evidence'].get(name,{}).get('source'),
                     'format_sources':ev['format_evidence'].get(name,{}).get('sources',[]) if status=='SEED_REGEX_CONFLICT' else [],
                     'transfer_supported_at_snapshot':snapshot['transfer_supported_at_snapshot'],'bank_id':None,'current_account_verified':False,'production_approved':False,'eligible_for_scoring':False,'route':'STAGING_ONLY'})
        if b not in seed:
            x=banks.setdefault(b,{'bin':b,'code_candidate':ev['directory']['codes'][b],'backend_name_candidate':r['backend_bank_name_candidate'],'source_names':set(),'row_count':0,'account_no_regex':None,'transfer_supported_at_snapshot':snapshot['transfer_supported_at_snapshot'],'active_db_status':'NOT_CONFIRMED','approval':'TEAM_REVIEW_REQUIRED'})
            x['source_names'].add(name);x['row_count']+=1
    for x in banks.values(): x['source_names']=sorted(x['source_names'])
    assert len(rows)==649 and len({x['id'] for x in rows})==649
    summary={'rows':len(rows),'previous_mapping':dict(C.Counter(x['old_mapping_status'] for x in rows)),'new_mapping':dict(C.Counter(x['new_mapping_status'] for x in rows)),'disposition':dict(C.Counter(x['disposition'] for x in rows)),'alias_rows_resolved':sum(x['alias_source'] is not None for x in rows),'missing_catalog_bins':len(banks),'directory_bin_exact_match':len(ev['directory']['ai3_revision_snapshot']['matched']),'snapshot_transfer_unsupported_rows':sum(not x['transfer_supported_at_snapshot'] for x in rows),'runtime_holds':sum(x['new_mapping_status']!='SEED_REGEX_MATCH' for x in rows),'db_actual':'NOT_RUN','production_approved':0,'source_catalog_sha256':sha(R/'bank_source_evidence_batch12.json'),'backend_seed_sha256':sha(ROOT/'scripts/init_postgres.py')}
    return summary,rows,sorted(banks.values(),key=lambda x:x['bin'])
if __name__=='__main__':
    s,r,c=review()
    dump(R/'bank_mapping_summary_batch12.json',s);dump(R/'bank_mapping_inventory_batch12.json',r);dump(R/'bank_catalog_candidate_batch12.json',c)
    print(s)
