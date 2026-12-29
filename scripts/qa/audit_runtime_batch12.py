"""Recheck frozen QA fixtures with unmodified backend and independent offline checks.
No API/DB/network, no label rewriting. Reference QR checks cover this QA fixture profile only.
"""
from __future__ import annotations
import binascii, collections as C, json, math, re, sys, urllib.parse
from decimal import Decimal
from itertools import combinations
from io import BytesIO
from importlib.metadata import version
from prepare_local_dataset import QA,ROOT,N,D,load,sample,dump,sha
sys.path.insert(0,str(ROOT))
from backend.app.services.nlp_service import NLPService
from backend.app.services.vision_service import VisionService, imagehash
from PIL import Image
R=QA/'reports/historical'
def ner():
    payload=sample('ner_eval'); rows=[]; totals=C.defaultdict(C.Counter); reasons=C.Counter(); missing=[]
    for r in payload['samples']:
        text=r['content']; want=r['expected_entities']; actual=NLPService.extract_vietnamese_entities(text)
        for k,vs in want.items():
            for x in vs:
                if k in ('urls','social_profiles'): found=x in text
                else:
                    opts=[x]
                    if k=='phone_numbers' and x.startswith('0'): opts+=['+84'+x[1:],'0084'+x[1:],'84'+x[1:]]
                    found=any(re.search(r'(?<![0-9])'+r'[ .\-\t\u00a0()\n]*'.join(re.escape(ch) for ch in alt)+r'(?![0-9])',text) for alt in opts)
                if not found: missing.append({'id':r['id'],'entity_type':k})
        diff={}
        for k in want:
            w,a=set(want[k]),set(actual[k]); totals[k].update({'tp':len(w&a),'fp':len(a-w),'fn':len(w-a)})
            if w!=a: diff[k]={'fn':sorted(w-a),'fp':sorted(a-w)}
        if not diff: continue
        tags=[]
        if 'phone_numbers' in diff:
            if diff['phone_numbers']['fn']: tags.append('PHONE_FORMAT_NORMALIZATION')
            if diff['phone_numbers']['fp']: tags.append('PHONE_CONTEXT_FALSE_POSITIVE')
        if 'bank_accounts' in diff:
            if diff['bank_accounts']['fn']: tags.append('BANK_CONTEXT_OR_GROUPING_MISSED')
            if diff['bank_accounts']['fp']: tags.append('BANK_NON_ACCOUNT_CONTEXT_FALSE_POSITIVE')
        if 'urls' in diff: tags.append('URL_SMART_QUOTES_OR_BARE_HOST')
        if 'social_profiles' in diff:
            tags.append('SOCIAL_HOST_VALIDATION' if 'SPOOF' in r['label'] else 'SOCIAL_URL_NORMALIZATION')
        reasons.update(tags)
        rows.append({'id':r['id'],'label':r['label'],'differences':diff,'issue_categories':tags,'disposition':'BACKEND_EXTRACTION_GAP_CANDIDATE_KEEP_EXPECTED','expected_label_changed':False})
    t=C.Counter()
    for v in totals.values():t.update(v)
    f1=2*t['tp']/(2*t['tp']+t['fp']+t['fn'])
    return {'samples':len(payload['samples']),'exact':len(payload['samples'])-len(rows),'mismatch_rows':len(rows),'micro':{**dict(t),'f1_pct':round(f1*100,2)},'per_entity':{k:{**dict(v),'f1_pct':round(200*v['tp']/(2*v['tp']+v['fp']+v['fn']),2)} for k,v in totals.items()},'categories_nonexclusive':dict(reasons),'expected_value_not_found_in_text':missing,'status':'PASS' if f1>=.9 else 'FAIL_NFR2_CONTROLLED_FIXTURE','labels_changed':0,'human_gold':'NOT_VERIFIED','failures':rows}
def tlv(s):
    i=0; out={}
    while i<len(s):
        if i+4>len(s) or not re.fullmatch('[0-9]{4}',s[i:i+4]): raise ValueError('TLV_HEADER')
        tag=s[i:i+2]; n=int(s[i+2:i+4]);i+=4
        if i+n>len(s):raise ValueError('TLV_LENGTH')
        if tag in out:raise ValueError('DUPLICATE_TAG_'+tag)
        out[tag]=s[i:i+n];i+=n
    return out
def required(d,k):
    if k not in d or not d[k]:raise ValueError('MISSING_OR_EMPTY_'+k)
    return d[k]
def money(v):
    if not re.fullmatch(r'[0-9]+(?:\.[0-9]+)?',v):raise ValueError('AMOUNT_FORMAT')
    n=Decimal(v)
    if n<0 or not n.is_finite():raise ValueError('AMOUNT_FORMAT')
    return float(n)
def qr_reference(raw):
    s=raw.strip()
    try:
        if not s.startswith('000201'):
            u=urllib.parse.urlsplit(s)
            if u.scheme not in ('http','https') or u.hostname!='img.vietqr.io' or u.username or u.password or u.port is not None:raise ValueError('URL_HOST_OR_SCHEME')
            m=re.fullmatch(r'/image/([0-9]{6})-([0-9]+)-(?:compact2|compact|qr_only|print)\.png',u.path)
            if not m:raise ValueError('URL_PATH_OR_BIN')
            query=urllib.parse.parse_qs(u.query,keep_blank_values=True)
            if any(len(v)!=1 for v in query.values()):raise ValueError('URL_DUPLICATE_QUERY')
            return True,{'bank_bin':m[1],'account_number':m[2],'amount':money(query['amount'][0]) if 'amount' in query else None,'purpose':query.get('addInfo',[None])[0]},'URL_QA_PROFILE'
        d=tlv(s)
        crc=required(d,'63')
        if list(d)[-1]!='63' or not re.fullmatch('[0-9a-fA-F]{4}',crc) or int(crc,16)!=binascii.crc_hqx(s[:-4].encode('utf8'),0xffff):raise ValueError('CRC')
        if required(d,'00')!='01' or d.get('01') not in (None,'11','12'):raise ValueError('PAYLOAD_INITIATION')
        if required(d,'53')!='704' or required(d,'58')!='VN':raise ValueError('CURRENCY_COUNTRY')
        m=tlv(required(d,'38'))
        if required(m,'00')!='A000000727' or required(m,'02')!='QRIBFTTA':raise ValueError('AID_SERVICE')
        a=tlv(required(m,'01')); b=required(a,'00'); acc=required(a,'01')
        if not re.fullmatch('[0-9]{6}',b) or not re.fullmatch('[0-9]+',acc):raise ValueError('BIN_ACCOUNT_FORMAT')
        return True,{'bank_bin':b,'account_number':acc,'amount':money(d['54']) if '54' in d else None,'purpose':tlv(d['62']).get('08') if '62' in d else None},'TLV_QA_PROFILE'
    except (ValueError,TypeError,KeyError,UnicodeError) as e:return False,{},str(e)
def qr():
    rows=[]; scores=C.Counter(); refcounts=C.Counter(); referrors=[]; flags=C.Counter()
    for x in sample('vietqr')['samples']:
        raw=x['qr_payload']; want=x['expected_valid']; actual=VisionService.parse_vietqr_tlv(raw); got=actual.is_valid
        ref,fields,reason=qr_reference(raw)
        scores['tp' if got and want else 'tn' if not got and not want else 'fp' if got else 'fn']+=1
        refcounts['match' if ref==want else 'mismatch']+=1
        if ref!=want:referrors.append({'id':x['id'],'expected_valid':want,'reference_valid':ref,'reason':reason})
        bad=[k for k in ('bank_bin','account_number','amount','purpose') if got and want and getattr(actual,k)!=x['expected'].get(k)]
        if got!=want or bad:
            group=x['test_case'].split('|')[1].strip() if '|' in x['test_case'] else 'LEGACY'
            cause='BACKEND_VALIDATION_GAP_CANDIDATE'
            if group=='URL_COMPAT':cause='URL_QUERY_CONTRACT_EXTENSION_REQUIRED'
            if x['id']=='VQR-313':cause='BACKEND_VALIDATION_GAP_AND_FIXTURE_DESCRIPTION_CLARIFICATION'
            flags[cause]+=1
            rows.append({'id':x['id'],'group':group,'expected_valid':want,'actual_valid':got,'reference_valid':ref,'reference_reason':reason,'field_mismatches':bad,'disposition':cause})
    addon=[json.loads(l)['record'] for l in (QA/'datasets/vn_three_tier/qr_synthetic_test_only.jsonl').read_text(encoding='utf8').splitlines() if l.strip()]
    a=C.Counter();af=[]
    for x in addon:
        if x['valid_status']=='UNDECODABLE':a['undecodable_not_applicable_to_payload_parser']+=1;continue
        got=VisionService.parse_vietqr_tlv(x['payload_raw']).is_valid; want=x['expected_valid']
        a['match' if got==want else 'mismatch']+=1
        if got!=want:af.append(x['sample_id'])
    return {'main_rows':500,'validity':dict(scores),'accuracy_pct':round((scores['tp']+scores['tn'])/500*100,2),'reference_status':dict(refcounts),'reference_label_disagreements':referrors,'field_mismatch_count':sum(len(x['field_mismatches']) for x in rows),'field_mismatch_rows':sum(bool(x['field_mismatches']) for x in rows),'issue_groups':dict(flags),'failures':rows,'legacy_contract_note':'VQR-02 intentionally expected parser ignores query but spec_query fields retained. Do not pool legacy/extension field metrics.','fixture_note_VQR_313':'Incorrect tag 38 length absorbs required top-level fields; expected invalid remains correct. Original wording length exceeds payload is not the actual failure mechanism.','addon':{'rows':len(addon),'parser_only':dict(a),'mismatch_ids':af,'image_decoder':'SEPARATE_BATCH12_RECOVERED_AI3_DECODER_REPORT'},'status':'FAIL','labels_changed':0,'bank_name_check':'NOT_RUN_REQUIRES_DB'}
def images():
    f=sorted((D/'images').glob('*.png')); rows=[]; hashes={}
    for p in f:
        with Image.open(p) as im:im.load();size=list(im.size);fmt=im.format
        row={'file':p.name,'sha256':sha(p),'bytes':p.stat().st_size,'dimensions':size,'format':fmt,'source_rights':'NOT_VERIFIED_MISSING_PER_IMAGE_SOURCE_AND_LICENSE' if p.name.startswith('qa_real_') else 'QA_CONTROL_REVIEW_ONLY','production_approved':False}
        try:
            h=VisionService.compute_phash(p.read_bytes());assert re.fullmatch('[a-f0-9]{16}',h)
            row['hash']=h;row['status']='PASS';hashes[p.name]=h
        except ValueError:
            if p.stat().st_size<=VisionService.MAX_IMAGE_BYTES:raise
            row['status']='EXPECTED_REJECT_OVERSIZE'
        rows.append(row)
    manifest=load(N/'images/manifest.json'); derivative=ROOT/'scripts/qa'/manifest['derivative_filename']; original=ROOT/'scripts/qa'/manifest['source_filename']
    # manifest paths relative to QA, not repo root.
    assert sha(derivative)==manifest['derivative_sha256'] and sha(original)==manifest['source_sha256']
    dh=VisionService.compute_phash(derivative.read_bytes())
    bounds=[]
    for d in (0,1,10,11,64):
        penalty,distance,_=VisionService.evaluate_image_similarity('0'*16,[f'{(1<<d)-1:016x}'])
        bounds.append({'distance':d,'actual':distance,'penalty':penalty,'pass':distance==d and (penalty>0)==(d<=10)})
    near=[]
    for (a,ha),(b,hb) in combinations(hashes.items(),2):
        d=VisionService.hamming_distance(ha,hb)
        if d<=10:near.append({'a':a,'b':b,'distance':d})
    return {'algorithm':'imagehash.phash' if imagehash is not None else 'DHASH_FALLBACK_NOT_PHASH','dependency_version':version('ImageHash') if imagehash is not None else None,'pillow_version':version('Pillow'),'numpy_version':version('numpy'),'scipy_version':version('scipy'),'raw_images':len(rows),'computed':len(hashes),'oversize_rejected':sum(r['status']=='EXPECTED_REJECT_OVERSIZE' for r in rows),'byte_duplicate_extras':len(rows)-len({r['sha256'] for r in rows}),'near_pair_count':len(near),'identical_phash_pairs':sum(x['distance']==0 for x in near),'near_pairs_review_only':near,'hamming_boundary':bounds,'derivative':{'file':derivative.name,'hash':dh,'sha256':sha(derivative),'status':'PASS_SIZE_ONLY_NOT_FORENSIC','previous_dhash_kept_separate':manifest['backend_hash']},'source_rights_unverified':sum(x['source_rights'].startswith('NOT_VERIFIED') for x in rows),'status':'PASS_TRUE_PHASH_RUNTIME' if imagehash is not None and all(x['pass'] for x in bounds) else 'BLOCKED_OR_FAIL','files':rows}
def main():
    for key,fn in [('ner',ner),('vietqr',qr),('image',images)]:
        r=fn();dump(R/(key+'_runtime_batch12.json'),r)
        print(key,json.dumps({k:v for k,v in r.items() if k not in ('failures','files','near_pairs_review_only')},ensure_ascii=False))
if __name__=='__main__':main()
