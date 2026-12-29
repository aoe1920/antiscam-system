"""Actual Backend QR decoder against verified recovered image files; no outbound calls."""
import collections as C,json,sys,time
from prepare_local_dataset import QA,N,ROOT,load,dump,sha
sys.path.insert(0,str(ROOT))
from backend.app.services.vision_service import VisionService
from importlib.metadata import version
import cv2
cv2.setNumThreads(1)
def run():
    m=load(N/'ai3_batch12/image_manifest.json')
    a={r['sample_id']:r for r in (json.loads(l)['record'] for l in (QA/'datasets/vn_three_tier/qr_synthetic_test_only.jsonl').read_text(encoding='utf8').splitlines() if l.strip())}
    rows=[]
    for img in m['files']:
        x=a[img['id']]; f=QA/img['relative_path']; assert sha(f)==x['image_sha256']==img['sha256']
        start=time.monotonic();got=VisionService.decode_qr_image(f.read_bytes());elapsed=round((time.monotonic()-start)*1000,2)
        expected=x['expected_decode']
        assert expected==x['payload_raw'] and (expected is None or isinstance(expected,str)),x['sample_id']
        passed=got==expected
        parsed=None
        if got is not None:parsed=VisionService.parse_vietqr_tlv(got).is_valid
        rows.append({'id':img['id'],'valid_status':x['valid_status'],'expected_decode':expected is not None,'decoded':got is not None,'exact_decode':passed,'parser_valid':parsed,'expected_valid':x['expected_valid'],'elapsed_ms':elapsed,'production_approved':False})
    return {'source_archive_sha256':m['archive_sha256'],'images':len(rows),'decoder_implementation':'Backend VisionService.decode_qr_image','opencv_version':cv2.__version__,'opencv_distribution_version':version('opencv-python-headless'),'complete_exact':sum(x['exact_decode'] for x in rows),'per_status':{k:dict(C.Counter('PASS' if x['exact_decode'] else 'FAIL' for x in rows if x['valid_status']==k)) for k in ('VALID','INVALID','UNDECODABLE')},'decode_expected_count':sum(x['expected_decode'] for x in rows),'actual_decoded_count':sum(x['decoded'] for x in rows),'end_to_end_parse_agreement_count':sum(x['exact_decode'] and (x['parser_valid']==x['expected_valid'] if x['decoded'] else not x['expected_valid']) for x in rows),'status':'PASS' if all(x['exact_decode'] for x in rows) else 'FAIL','timing_scope':'local method only, not API NFR latency','rows':rows}
if __name__=='__main__':
    r=run();dump(QA/'reports/historical/ai3_qr_decode_batch12.json',r)
    print(json.dumps({k:v for k,v in r.items() if k!='rows'},ensure_ascii=False,indent=2))
