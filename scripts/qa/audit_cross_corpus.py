"""Cross-corpus exact overlap and provenance metadata checks, not live source verification."""
import json,collections as C,re
from prepare_local_dataset import QA,ROOT,D,sample,load,dump,backend_url_normalizer
def main():
    norm=backend_url_normalizer()
    p,b,u,g,t,n=[sample(k) for k in ['phone','bank','url','graph','text','ner_eval']]
    base_set={r['case_id'] for r in g['cases'][:50]}
    prev=load(QA/'reports/prior_qa200_source_review.json')
    cases={r['case_id']:r for r in g['cases']}
    unmatched=[r['case_id'] for r in prev if r['case_id'] not in cases or r['source_url']!=cases[r['case_id']]['source_url'] or r['indicators']!=cases[r['case_id']]['indicator_count']]
    assert not unmatched and len(prev)==200 and {r['case_id'] for r in prev}==set(cases)-base_set
    addon=QA/'datasets/vn_three_tier'
    main_urls={norm(r['url_normalized'])['normalized_url']:r['sample_id'] for r in u}
    main_text={re.sub(r'\s+',' ',r['content']).strip():r['id'] for r in t['samples']}
    same_url=[]; bad_url=[]; same_text=[]
    for line in (addon/'url_vn_source_listed_NOT_APPROVED.jsonl').read_text(encoding='utf-8-sig').splitlines():
        if not line.strip(): continue
        r=json.loads(line)
        try: val=norm(r['normalized'])['normalized_url']
        except Exception: bad_url.append(r['sample_id']); continue
        if val in main_urls: same_url.append({'sample_id':r['sample_id'],'main_id':main_urls[val]})
    for line in (addon/'text_sms_source_labels_not_gold.jsonl').read_text(encoding='utf-8-sig').splitlines():
        if not line.strip(): continue
        r=json.loads(line); val=re.sub(r'\s+',' ',r['text']).strip()
        if val in main_text: same_text.append({'sample_id':r['sample_id'],'main_id':main_text[val]})
    # Distinct tiers have distinct semantics; cross-overlap is recorded rather than pooled or deleted.
    out={'prior_review_metadata':{'matched_cases':len(prev),'states':dict(C.Counter(r['state'] for r in prev)),'source_recheck_all_live':'NOT_RUN'},'main_vs_addon_url_overlap':same_url,'addon_url_normalization_failures':bad_url,'main_vs_addon_text_whitespace_overlap':same_text,
         'date_presence':{k:{'count':len(rows),'source_date_present':sum(bool(r.get('source_date')) for r in rows),'published_at_present':sum(bool(r.get('published_at')) for r in rows),'detected_at_source_present':sum(bool(r.get('detected_at_source')) for r in rows)} for k,rows in [('phone',p),('bank',b),('url',u),('cases',g['cases'])]},
         'source_status':{k:dict(C.Counter(str(r.get('source_check') or r.get('source_confirmation_status')) for r in rows)) for k,rows in [('phone',p),('bank',b),('url',u),('cases',g['cases'])]},
         'rights_status':{k:dict(C.Counter(str(r.get('publication_rights') or r.get('rights_status') or r.get('license')) for r in rows)) for k,rows in [('phone',p),('bank',b),('url',u)]},
         'note':'No pooling of main and addon for metrics. No live crawling of malicious URLs. Previous 200-case review metadata is not independent proof of current threats or rights.'}
    dump(QA/'reports/cross_corpus_audit.json',out)
    print(json.dumps({'prior_review_metadata':out['prior_review_metadata'],'overlap_url':len(same_url),'overlap_text':len(same_text),'addon_url_normalization_failures':len(bad_url),'date_presence':out['date_presence']},ensure_ascii=False,indent=2))
if __name__=='__main__': main()
