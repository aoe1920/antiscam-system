"""Offline row-level provenance/overlap audit. No network, promotion or raw mutations."""
import collections as C
import hashlib, json, re, unicodedata, urllib.parse, uuid
from datetime import datetime
from prepare_local_dataset import QA, sample, load, dump, backend_url_normalizer, sha, unique_pairs

A=QA/'datasets/vn_three_tier'
R=QA/'reports/historical'
def rows(name):
    return [json.loads(s,object_pairs_hook=unique_pairs) for s in (A/name).read_text(encoding='utf-8').splitlines() if s.strip()]
def digest(value):
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf-8')).hexdigest()
def counts(seq): return dict(C.Counter(seq))
def groups(seq):
    c=C.Counter(seq)
    return {'groups':sum(v>1 for v in c.values()),'extra_rows':sum(v-1 for v in c.values())}
def text_key(s): return unicodedata.normalize('NFC',re.sub(r'\s+',' ',s).strip())
def review():
    m=load(A/'manifest.json')
    for name,meta in m['files'].items():
        assert sha(A/name)==meta['sha256'] and len(rows(name))==m['counts'][name],name
    assert not rows('A_approved_web_iocs.jsonl')
    u=rows('url_vn_source_listed_NOT_APPROVED.jsonl')
    main={r['source_record_id']:r for r in sample('url') if 'phishvn_source_fields' in r}
    assert len(main)==1671
    norm=backend_url_normalizer()
    ids=set(); keys=[]; host_splits=C.defaultdict(set); inventory=[]; flags=C.Counter()
    fields={'url_normalized':'normalized','url_original':'indicator_value','domain':'hostname','source_observations':'source_observations','confidence_tier':'confidence_tier','license':'license','source_url':'source_url'}
    for r in u:
        sid=r['source_record_id']; uuid.UUID(sid); assert sid not in ids; ids.add(sid)
        assert r['release_approved'] is False and r['smartguard_status']=='SOURCE_LISTED_UNVERIFIED'
        assert r['license']=='CC BY 4.0' and r['source_url']=='https://data.mendeley.com/datasets/b97hxbxtpd/5'
        o,=r['source_observations']; assert o['tier'].upper()==r['confidence_tier']
        p=urllib.parse.urlsplit(r['normalized']); d=norm(r['normalized']); keys.append(d['normalized_url'])
        host_splits[d['domain']].add(o['split'])
        fl=[]
        if d['domain']!=r['hostname']: fl.append('HOST_NORMALIZATION_DIFF')
        if p.query or p.fragment: fl.append('BACKEND_DROPS_QUERY_OR_FRAGMENT')
        if p.port is not None: fl.append('BACKEND_DROPS_EXPLICIT_PORT')
        if o['channel']!='url': fl.append('UPSTREAM_NON_URL_CHANNEL_REVIEW')
        if not o['collected_at_source'] or str(o['collected_at_source']).lower()=='nan': fl.append('SOURCE_OBSERVATION_DATE_MISSING')
        if not o['scraped_at_source']: fl.append('SOURCE_SCRAPE_DATE_MISSING')
        else: datetime.fromisoformat(o['scraped_at_source'].replace('Z','+00:00'))
        mr=main.get(sid); match=None
        if mr:
            assert all(mr[k]==r[v] for k,v in fields.items()),sid
            assert mr['production_approved'] is False and mr['reviewer_approved'] is False and mr['current_threat_status']=='UNKNOWN'
            assert mr['phishvn_source_fields']['id']==sid
            assert mr['scope'] in ('HOST_LISTED','EXACT_URL')
            match=mr['sample_id']
        flags.update(fl)
        inventory.append({'addon_id':r['sample_id'],'main_id':match,'source_record_id':sid,'source_row_sha256':digest(r),'backend_key_sha256':digest(d['normalized_url']),'tier':r['confidence_tier'],'source_feed':o['source'],'upstream_split':o['split'],'scope':mr['scope'] if mr else 'UNREVIEWED_SOURCE_SCOPE','flags':fl,'disposition':'UPSTREAM_SOURCE_LISTED_HISTORICAL_ONLY','independent_original_csv_match':'BLOCKED_NO_ORIGINAL_ARCHIVE','current_threat':'UNKNOWN','score_eligible':False})
    assert set(main)<=ids and len(u)==len(ids)==19627
    sms=rows('text_sms_source_labels_not_gold.jsonl'); texts=sample('text')['samples']
    maintext=C.defaultdict(list)
    for r in texts: maintext[text_key(r['content'])].append(r)
    sms_groups=C.defaultdict(list)
    overlap=[]; privacy=[]
    for r in sms:
        assert r['release_approved'] is False
        k=text_key(r['text']); sms_groups[k].append(r)
        if k in maintext:
            overlap.append({'addon_id':r['sample_id'],'main_ids':[x['id'] for x in maintext[k]],'main_labels':sorted({x['label'] for x in maintext[k]}),'addon_label':r['smartguard_label']})
        if re.search(r'(?:\botp\b|mã xác thực|ma xac thuc).{0,64}\b\d{4,8}\b',r['text'],re.I): privacy.append(r['sample_id'])
    dup_sms=[{'sample_ids':[r['sample_id'] for r in g],'splits':sorted({str(r['split']) for r in g}),'labels':sorted({r['source_label_semantics'] for r in g})} for g in sms_groups.values() if len(g)>1]
    cross_split=[g for g in dup_sms if 'train' in g['splits'] and 'test' in g['splits']]
    conflicts=[g for g in dup_sms if len(g['labels'])>1]
    ns=rows('graph_nodes_synthetic_test_only.jsonl'); es=rows('graph_edges_synthetic_test_only.jsonl'); byid={n['node_id']:n for n in ns}
    assert len(byid)==len(ns) and len({e['edge_id'] for e in es})==len(es)
    assert all(n['synthetic'] is True and n['data_origin']=='SYNTHETIC' for n in ns)
    for e in es: assert e['synthetic'] is True and e['data_origin']=='SYNTHETIC' and e['source_node_id'] in byid and e['target_node_id'] in byid
    qr=rows('qr_synthetic_test_only.jsonl'); assert all(r['data_origin']=='SYNTHETIC' and r['release_approved'] is False for r in qr)
    cases=rows('case_evidence_metadata_review_only.jsonl')
    assert all(r['license']=='PUBLICATION_REFERENCE_ONLY_REUSE_NOT_GRANTED' for r in cases)
    summary={'purpose':'QA_ONLY_NOT_RELEASE','manifest_sha256':sha(A/'manifest.json'),'addon_hash_and_count_status':'PASS','url':{'rows':len(u),'main_rows':len(main),'main_exact_crossmatch':sum(x['main_id'] is not None for x in inventory),'duplicated_across_corpora':len(main),'source_id_duplicates':0,'backend_key_duplicates':groups(keys),'backend_host_across_splits':sum(len(v)>1 for v in host_splits.values()),'tier':counts(x['tier'] for x in inventory),'source_feed':counts(x['source_feed'] for x in inventory),'main_scope':counts(r['scope'] for r in main.values()),'flags':dict(flags),'original_csv_independent_row_matches':0,'original_csv_check':'BLOCKED_NO_ORIGINAL_ARCHIVE','current_threat_verified':0,'score_eligible':0},
       'sms':{'count':len(sms),'review_status':counts(r['review_status'] for r in sms),'split':counts(str(r['split']) for r in sms),'main_overlap':len(overlap),'known_label_conflicts_main_overlap':sum(x['addon_label']!='UNKNOWN' and x['addon_label'] not in x['main_labels'] for x in overlap),'duplicate_exact_normalized_groups':len(dup_sms),'cross_train_test_exact_groups':len(cross_split),'source_label_conflict_groups':len(conflicts),'potential_otp_privacy_review_count':len(privacy),'human_gold':'NOT_VERIFIED'},
       'synthetic_graph':{'nodes':len(ns),'edges':len(es),'types':counts(n['node_type'] for n in ns),'relations':counts(e['relation_type'] for e in es),'edge_endpoint_check':'PASS','duplicate_edge_triples':groups((e['source_node_id'],e['relation_type'],e['target_node_id']) for e in es),'operational_import':'PROHIBITED_TEST_FIXTURES_ONLY'},
       'synthetic_qr':{'count':len(qr),'fixture_status':counts(r['record']['valid_status'] for r in qr),'runtime':'NOT_RUN'},'case_metadata':{'rows':len(cases),'distinct_urls':len({r['source_url'] for r in cases}),'reuse_rights':'NOT_GRANTED'},'approved_count':0}
    return summary,inventory,{'main_overlap':overlap,'exact_duplicate_groups':dup_sms,'potential_otp_privacy_review_ids':privacy}
def main():
    s,u,t=review(); dump(R/'upstream_corpus_summary.json',s);dump(R/'upstream_url_inventory.json',u);dump(R/'upstream_sms_review_queue.json',t)
    print(json.dumps(s,ensure_ascii=False,indent=2))
if __name__=='__main__': main()
