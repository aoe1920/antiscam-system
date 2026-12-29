"""Verify received QA folder before running tools. No network."""
from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parent
m=json.loads((root/'SHA256SUMS.json').read_text(encoding='utf-8'))
bad=[]
for rel,d in m['files'].items():
    p=root/rel
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=d: bad.append(rel)
if bad:
    print('PACKAGE FAIL: changed/missing files:',*bad,sep='\n');sys.exit(1)
print('PACKAGE PASS:',len(m['files']),'files match SHA-256')
