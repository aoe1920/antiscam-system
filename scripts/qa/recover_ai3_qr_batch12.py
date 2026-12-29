"""Recover exact synthetic QR image bytes from verified original AI3 revision, not regenerate fixtures."""
import hashlib,json,sys,zipfile
from pathlib import Path
from prepare_local_dataset import QA,N,load,dump,sha
PREFIX='AI3_QR_GRAPH_PACKAGE/'
EXPECTED='a87b586070a60a026e9ff492f7ceb6585366503ff29d382ac15f953403df8e3d'
OUT=N/'ai3_batch12'
def restore(archive):
    assert sha(archive)==EXPECTED
    rows=[json.loads(l)['record'] for l in (QA/'datasets/vn_three_tier/qr_synthetic_test_only.jsonl').read_text(encoding='utf8').splitlines() if l.strip()]
    inv=[]
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        original={x['sample_id']:x for x in map(json.loads,z.read(PREFIX+'qr_samples.jsonl').decode('utf8').splitlines())}
        assert len(original)==len(rows)==120
        for r in rows:
            assert original[r['sample_id']]==r and r['data_origin']=='SYNTHETIC'
            rel='images/qr/'+r['sample_id']+'.png'
            assert r['image_path']==rel
            b=z.read(PREFIX+rel); assert hashlib.sha256(b).hexdigest()==r['image_sha256']
            path=OUT/rel;path.parent.mkdir(parents=True,exist_ok=True)
            if path.exists():assert path.read_bytes()==b
            else:path.write_bytes(b)
            inv.append({'id':r['sample_id'],'relative_path':str(path.relative_to(QA)).replace('\\','/'),'sha256':sha(path),'data_origin':'SYNTHETIC','license':r['license'],'valid_status':r['valid_status'],'production_approved':False})
    dump(OUT/'image_manifest.json',{'archive_sha256':EXPECTED,'archive_name':'AI3_QR_GRAPH_PACKAGE_REVISION2_1_1.zip','source_revision':'2.1.1','count':len(inv),'source_record_exact_match':120,'image_hash_match':120,'purpose':'EXACT_ARCHIVE_COPY_QA_SYNTHETIC_FIXTURES_ONLY','files':inv})
if __name__=='__main__':restore(Path(sys.argv[1]))
