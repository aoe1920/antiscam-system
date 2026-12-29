"""Compare addon SMS to verified AI1 normalized revision and archived raw source, no raw text output."""
import argparse, collections as C,csv,hashlib,io,json,re,unicodedata,zipfile
from pathlib import Path
from prepare_local_dataset import QA,sha,dump,load
R=QA/'reports/historical'
def hash_norm(text):
    return hashlib.sha256(re.sub(r'\s+',' ',unicodedata.normalize('NFC',str(text or '')).replace('\u200b','').strip()).encode('utf8')).hexdigest()
def audit(path):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
        b='AI1_TEXT_PACKAGE_REV5_1/'
        m=json.loads(z.read(b+'manifest.json')); assert m['revision']=='2.5.1'
        for x in m['artifacts']:
            payload=z.read(b+x['path']);assert len(payload)==x['bytes'] and hashlib.sha256(payload).hexdigest()==x['sha256'],x['path']
        raw={r['message_id']:r for r in csv.DictReader(io.TextIOWrapper(z.open(b+'raw/sms/full_dataset.csv'),encoding='utf-8-sig',newline=''))}
        norm={r['sample_id']:r for r in map(json.loads,z.read(b+'normalized/sms/text_real_sms.jsonl').decode().splitlines())}
        addon=[json.loads(l) for l in (QA/'datasets/vn_three_tier/text_sms_source_labels_not_gold.jsonl').read_text(encoding='utf8').splitlines() if l.strip()]
        assert len(raw)==len(norm)==len(addon)==2991
        matches=C.Counter();diffs=[]
        fields={'text':'text','source_label_semantics':'source_label_semantics','smartguard_label':'smartguard_label','review_status':'label_review_status','split':'split','license':'license','source_url':'source_url'}
        for r in addon:
            n=norm.get(r['sample_id']); diff=[]
            if not n:diff.append('sample_id')
            else:
                matches['id']+=1
                for k,t in fields.items():
                    if r[k]==n[t]:matches[k]+=1
                    else:diff.append(k)
                a=raw.get(n['source_record_id'])
                if a is None:diff.append('source_record_id')
                else:
                    pairs={'raw_label':a['label']==n['source_original_label'],'original_content_sha':hash_norm(a['message'])==n['source_content_sha256'],'normalized_content_sha':hash_norm(r['text'])==n['content_sha256']}
                    for k,match in pairs.items():
                        if match:matches[k]+=1
                        else:diff.append(k)
                    if a['message']==r['text']:matches['raw_text_identical']+=1
                    if n['privacy_redaction_applied']:matches['privacy_flagged_rows']+=1
            if diff:diffs.append({'id':r['sample_id'],'fields':diff})
        otp=load(R/'upstream_sms_review_queue.json')['potential_otp_privacy_review_ids']
        return {'archive_name':path.name,'archive_sha256':sha(path),'revision':m['revision'],'source_revision':m['source_revisions']['sms'],'manifest_entries_verified':len(m['artifacts']),'rows':len(addon),'matched_fields':dict(matches),'mismatch_rows':len(diffs),'differences':diffs,'potential_otp_privacy_review_rows':len(otp),'source_labels':dict(C.Counter(r['source_label_semantics'] for r in addon)),'target_labels':dict(C.Counter(r['smartguard_label'] for r in addon)),'human_gold':'NOT_VERIFIED','training_release':'HOLD_HUMAN_LABEL_PRIVACY_AND_SPLIT_REVIEW','license_declared':'CC BY 4.0 in archive README_SOURCE.md','production_approved':False,'status':'PASS_ARCHIVE_PROVENANCE_ONLY' if not diffs else 'REVIEW_DIFFERENCES'}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive',type=Path);a=p.parse_args();r=audit(a.archive);dump(R/'sms_archive_batch13.json',r);print(json.dumps({k:v for k,v in r.items() if k!='differences'},indent=2))
