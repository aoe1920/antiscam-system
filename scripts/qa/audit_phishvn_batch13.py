"""Offline provenance audit against the user's archived PhishVN v3.1.1 release; no target URL visits."""
from __future__ import annotations
import argparse,csv,io,zipfile,hashlib,re,json,collections as C
from pathlib import Path
from prepare_local_dataset import QA,sha,dump
R=QA/'reports/historical'
def audit(path):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
        entries=re.findall(r'^([a-f0-9]{64})  (.+?)  \((\d+) bytes\)$',z.read('MANIFEST.txt').decode(),re.M)
        assert len(entries)==14
        for h,n,s in entries:
            b=z.read(n);assert len(b)==int(s) and hashlib.sha256(b).hexdigest()==h,n
        data=list(csv.DictReader(io.TextIOWrapper(z.open('data/dataset_url.csv'),encoding='utf-8-sig',newline='')))
        idx={r['id']:r for r in data}; assert len(idx)==len(data)==53116
        assert 'CC BY 4.0' in z.read('LICENSE').decode()
        source=[json.loads(l) for l in (QA/'datasets/vn_three_tier/url_vn_source_listed_NOT_APPROVED.jsonl').read_text(encoding='utf8').splitlines() if l.strip()]
        fields={'source':'source','label_source':'label_source','status':'status','tier':'tier','split':'split','collected_at_source':'collected_at','scraped_at_source':'scraped_at','scenario':'scenario','impersonated_org':'impersonated_org','channel':'channel','lang':'lang'}
        matches=C.Counter();issues=[];full=[];byfeed=C.Counter()
        for row in source:
            old=idx.get(row['source_record_id']); diff=[]
            if old is None: diff.append('SOURCE_ID_MISSING')
            else:
                matches['id']+=1; byfeed[old['source']]+=1
                for qa,c in [('indicator_value','url'),('normalized','url_norm'),('hostname','domain')]:
                    if row[qa]!=old[c]:diff.append(qa)
                    else:matches[qa]+=1
                if old['label']!='phishing':diff.append('label')
                else:matches['label_phishing']+=1
                o=row['source_observations'][0]
                for qa,c in fields.items():
                    if str(o.get(qa) or '')!=str(old[c] or ''):diff.append(qa)
                    else:matches[qa]+=1
            if diff:issues.append({'sample_id':row['sample_id'],'source_record_id':row['source_record_id'],'mismatch_fields':diff})
            else:full.append(row['sample_id'])
        return {'archive_name':path.name,'archive_sha256':sha(path),'archive_manifest_verified':len(entries),'archive_crc':'PASS','archive_rows':len(data),'source_unique_ids':len(idx),'addon_rows':len(source),'matched_fields':dict(matches),'source_feeds':dict(byfeed),'exact_relevant_fields_count':len(full),'mismatch_rows':len(issues),'mismatch_fields':dict(C.Counter(f for x in issues for f in x['mismatch_fields'])),'differences':issues,'license_declared_by_archive':'CC BY 4.0','license_sha256':hashlib.sha256(z.read('LICENSE')).hexdigest(),'citation_sha256':hashlib.sha256(z.read('CITATION.cff')).hexdigest(),'license_scope':'Original archive license; attribution and upstream constraints still apply, no verification of live websites or current threat; no public release approval.','status':'PASS_ARCHIVE_ROW_PROVENANCE' if not issues else 'REVIEW_DIFFERENCES','production_approved':False,'source_url_visited':False}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive',type=Path);a=p.parse_args(); r=audit(a.archive);dump(R/'phishvn_archive_batch13.json',r);print(json.dumps({k:v for k,v in r.items() if k!='differences'},ensure_ascii=False,indent=2))
