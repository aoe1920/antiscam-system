"""Only fixed QA-local stores; never read project .env or user supplied remote DSN."""
from __future__ import annotations
import json, os, subprocess, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
COMPOSE=ROOT/'scripts/qa/local/compose.qa.yml'
PROJECT='smartguard_qa_local'
DSN='postgresql://sg_qa_local:sg_qa_local_only_2026@127.0.0.1:15432/smartguard_qa_local'
NEO_URI='bolt://127.0.0.1:17687'
NEO_AUTH=('neo4j','sg_qa_local_only_2026')
API_PORT=18000
def docker_guard():
    for service, inner, outer in [('postgres','5432/tcp','15432'),('neo4j','7687/tcp','17687')]:
        ids=subprocess.check_output(['docker','compose','-p',PROJECT,'-f',str(COMPOSE),'ps','--status','running','-q',service],text=True).split()
        if len(ids)!=1: raise RuntimeError('QA container not running: '+service)
        info=json.loads(subprocess.check_output(['docker','inspect',ids[0]],text=True))[0]
        labels=info['Config']['Labels']; ports=info['NetworkSettings']['Ports'].get(inner) or []
        if labels.get('com.docker.compose.project')!=PROJECT or labels.get('com.docker.compose.service')!=service or labels.get('smartguard.qa.isolated')!='true' or ports!=[{'HostIp':'127.0.0.1','HostPort':outer}]:
            raise RuntimeError('Not the exact dedicated QA container: '+service)
def safe_env():
    keep={'PATH','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','APPDATA','LANG','LC_ALL','VIRTUAL_ENV'}
    env={k:v for k,v in os.environ.items() if k.upper() in keep}
    env.update({'PYTHONPATH':str(ROOT),'PYTHONUTF8':'1','PYTHONUNBUFFERED':'1','OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1','APP_ENV':'development','DATABASE_URL':DSN,'POSTGRES_SERVER':'127.0.0.1','POSTGRES_PORT':'15432','POSTGRES_DB':'smartguard_qa_local','NEO4J_URI':NEO_URI,'NEO4J_USER':NEO_AUTH[0],'NEO4J_USERNAME':NEO_AUTH[0],'NEO4J_PASSWORD':NEO_AUTH[1],'NEO4J_DATABASE':'neo4j','SUPABASE_URL':'','SUPABASE_SERVICE_KEY':'','GEMINI_API_KEY':'','GEMINI_API_KEYS':'','GOOGLE_SAFE_BROWSING_KEY':'','GOOGLE_CLIENT_ID':'','REDIS_URL':'','FIREBASE_SERVICE_ACCOUNT_JSON':'','FIREBASE_CREDENTIALS_PATH':'__qa_no_firebase__.json','GOOGLE_APPLICATION_CREDENTIALS':'__qa_no_firebase__.json','CORS_ORIGINS':'http://localhost:3000,http://127.0.0.1:3000','NO_PROXY':'127.0.0.1,localhost'})
    return env

def initialize():
    docker_guard()
    # Existing initializer reads project SQL by relative path; DATABASE_URL is fixed.
    subprocess.run([sys.executable,str(ROOT/'scripts/init_postgres.py')],cwd=ROOT,env=safe_env(),check=True)
    # Run Neo4j initializer from an empty directory, so .env cannot be loaded.
    with tempfile.TemporaryDirectory() as d:
        subprocess.run([sys.executable,str(ROOT/'scripts/init_neo4j.py')],cwd=d,env=safe_env(),check=True)
def launch():
    docker_guard()
    with tempfile.TemporaryDirectory() as d:
        subprocess.run([sys.executable,'-m','uvicorn','backend.app.main:app','--host','127.0.0.1','--port',str(API_PORT)],cwd=d,env=safe_env(),check=True)
if __name__=='__main__':
    if sys.argv[1:]==['--initialize']: initialize()
    elif sys.argv[1:]==['--start-backend']: launch()
    else: raise SystemExit('Usage: python scripts/qa/local_env_guard.py --initialize | --start-backend')
