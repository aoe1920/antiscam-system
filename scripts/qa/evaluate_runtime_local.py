"""Offline runtime evidence from the unmodified backend; only pure service methods."""
import json,sys,collections as C,re
from pathlib import Path
from prepare_local_dataset import ROOT,QA,D,sample,sha,dump
sys.path.insert(0,str(ROOT))
from backend.app.services.vision_service import VisionService,imagehash
from backend.app.services.nlp_service import NLPService
def main():
    out={}
    text=sample('text')['samples']; grouped=C.defaultdict(lambda: C.Counter())
    mismatches=[]
    for x in text:
        got,_=NLPService.classify_tactics(x['content']); want=x.get('expected_tactics',[])
        ok=set(got)==set(want); scope=x.get('evaluation_scope') or 'UNSPECIFIED'; c=grouped[scope]
        c['samples']+=1; c['exact']+=ok
        c['tp']+=len(set(got)&set(want)); c['fp']+=len(set(got)-set(want)); c['fn']+=len(set(want)-set(got))
        if not ok: mismatches.append({'id':x['id'],'scope':scope,'expected':want,'actual':got})
    out['text_tactics']={'status':'EXPLORATORY_NOT_HUMAN_GOLD','samples':len(text),'exact':len(text)-len(mismatches),'groups':{k:dict(v) for k,v in grouped.items()},'mismatches':mismatches}
    results=[]
    for f in sorted((D/'images').glob('*.png')):
        row={'file':f.name,'sha256':sha(f),'bytes':f.stat().st_size,'source_scope':'BASELINE_CONTROL_DOCUMENTED_BY_QA_README' if not f.name.startswith('qa_real_') else 'NO_PER_IMAGE_PROVENANCE_IN_PROJECT_SOURCE','production_approved':False}
        try:
            h=VisionService.compute_phash(f.read_bytes()); assert re.fullmatch('[0-9a-f]{16}',h)
            row['runtime_hash']=h; row['status']='UNEXPECTED_ACCEPT_OVERSIZE' if row['bytes']>VisionService.MAX_IMAGE_BYTES else 'PASS'
        except Exception as e: row['status']='EXPECTED_REJECT_SIZE' if row['bytes']>VisionService.MAX_IMAGE_BYTES and isinstance(e,ValueError) else 'FAIL'; row['error_type']=type(e).__name__
        results.append(row)
    hs=[r['runtime_hash'] for r in results if r['status']=='PASS']
    base='0000000000000000'; bounds=[]
    for d in [0,1,10,11,64]:
        b=f'{(1<<d)-1:016x}'
        penalty,distance,_=VisionService.evaluate_image_similarity(base,[b])
        passed=distance==d and ((penalty>0)==(d<=10))
        bounds.append({'expected_distance':d,'actual_distance':distance,'penalty':penalty,'pass':passed})
    out['image_runtime']={'algorithm':'imagehash.phash' if imagehash is not None else 'BACKEND_DHASH_FALLBACK_NOT_PHASH','computed':len(hs),'total':len(results),'algorithm_status':'PASS' if imagehash is not None and all(r['status'] in ('PASS','EXPECTED_REJECT_SIZE') for r in results) else 'BLOCKED_TRUE_PHASH' if imagehash is None else 'FAIL','expected_size_rejections':sum(r['status']=='EXPECTED_REJECT_SIZE' for r in results),'fallback_hash_collision_extras':len(hs)-len(set(hs)),'boundary_status':'PASS' if all(x['pass'] for x in bounds) else 'FAIL','hamming_boundary':bounds,'files':results}
    q=sample('vietqr')['samples']; flags=C.Counter(); failures=[]; valid_tp=valid_tn=valid_fp=valid_fn=0
    for x in q:
        v=VisionService.parse_vietqr_tlv(x['qr_payload']); want=x['expected_valid']; got=v.is_valid
        if got and want: valid_tp+=1
        elif not got and not want: valid_tn+=1
        elif got: valid_fp+=1
        else: valid_fn+=1
        bad_fields=[k for k in ['bank_bin','account_number','amount','purpose'] if getattr(v,k)!=x['expected'].get(k)] if got and want else []
        if got!=want or bad_fields:
            group=x['test_case'].split('|')[1].strip() if '|' in x['test_case'] else 'LEGACY'
            flags[group]+=1
            failures.append({'id':x['id'],'test_case':x['test_case'],'expected_valid':want,'actual_valid':got,'field_mismatches':bad_fields,
                'classification':'REVIEW_FIXTURE_TLV_LENGTH_VS_PARSER' if x['id']=='VQR-313' else 'API_CONTRACT_EXTENSION_REVIEW' if group=='URL_COMPAT' else 'BACKEND_VALIDATION_GAP_CANDIDATE'})
    out['vietqr']={'status':'FAIL','samples':len(q),'valid_tp':valid_tp,'invalid_tn':valid_tn,'false_valid':valid_fp,'false_invalid':valid_fn,'exact_validity_accuracy':(valid_tp+valid_tn)/len(q),'group_failures':dict(flags),'failure_rows':failures,'bank_name':'NOT_TESTED_REQUIRES_LOCAL_DB'}
    dump(QA/'reports/runtime_local.json',out)
    print(json.dumps({'text_tactics':{k:v for k,v in out['text_tactics'].items() if k not in ('mismatches','groups')},'image':{k:v for k,v in out['image_runtime'].items() if k!='files'},'qr':{k:v for k,v in out['vietqr'].items() if k!='failure_rows'}},ensure_ascii=False,indent=2))
if __name__=='__main__': main()
