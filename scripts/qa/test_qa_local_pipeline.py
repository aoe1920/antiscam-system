import json,os,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from import_local_qa import data,staging_rows,summarize,sqlite_stage,BASE,SMOKE_NODE_IDS,SMOKE_EDGE_IDS,SMOKE_VALUES,permitted_synthetic_snapshot
from local_env_guard import docker_guard,safe_env
class PipelineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw,cls.p,cls.graph,cls.q=data('full')
        cls.records=list(staging_rows(cls.raw,cls.p,cls.q))
    def test_counts(self):
        p=summarize(self.raw,self.p,self.graph,self.records)
        self.assertEqual(p['raw_counts'],{'phone':414,'bank':649,'url':1743,'cases':250,'nodes':1263,'edges':1013})
        self.assertEqual(p['staging_total'],36611)
        self.assertEqual(p['graph_web_projection'],{'nodes':1237,'edges':991})
        self.assertEqual(p['graph_held'],{'nodes':26,'edges':22})
    def test_staging_only_and_synthetic_guard(self):
        plan=summarize(self.raw,self.p,self.graph,self.records)
        self.assertEqual(plan['operational_real_graph'],{'nodes':0,'edges':0})
        self.assertEqual(plan['real_data_route'],'STAGING_ONLY')
        def mock(ids): return [{'id':i,'synthetic':True,'local':True,'approved':False} for i in ids]
        self.assertTrue(permitted_synthetic_snapshot([],[],False))
        nodes,edges=mock(SMOKE_NODE_IDS),mock(SMOKE_EDGE_IDS)
        self.assertTrue(permitted_synthetic_snapshot(nodes,edges,True))
        self.assertFalse(permitted_synthetic_snapshot(nodes,edges,False))
        self.assertFalse(permitted_synthetic_snapshot(nodes+mock(['legacy']),edges,True))
        self.assertFalse(permitted_synthetic_snapshot(nodes,edges[:-1],True))
        nodes[0]['approved']=True
        self.assertFalse(permitted_synthetic_snapshot(nodes,edges,True))
        self.assertFalse(set(SMOKE_VALUES.values()) & {r['account_number'] for r in self.raw['bank']})
    def test_baseline(self):
        raw,p,g,q=data('baseline')
        self.assertEqual({k:len(v) for k,v in raw.items()},BASE)
        self.assertEqual(len(g['nodes']),396)
        self.assertEqual(len(g['edges']),350)
    def test_no_promotion(self):
        for r in self.graph['nodes']:
            props=r['properties']
            self.assertFalse(props.get('production_approved'))
            self.assertNotEqual(props.get('status'),'APPROVED')
            self.assertNotIn(props.get('risk_level'),('HIGH_RISK','CRITICAL'))
        self.assertTrue(all(not r['is_blacklisted'] for k in ('phone','bank') for r in self.p[k]))
        self.assertTrue(all(not r['is_active'] and r['threat_type'] is None for r in self.p['url']))
    def test_sqlite_and_overwrite_guard(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/'test.sqlite3'
            result=sqlite_stage(p,self.records)
            self.assertEqual(sum(result.values()),36611)
            with self.assertRaises(FileExistsError): sqlite_stage(p,self.records)
    def test_env_guard(self):
        with patch.dict(os.environ,{'DATABASE_URL':'postgresql://production.invalid/db','NEO4J_URI':'neo4j+s://production.invalid','GEMINI_API_KEY':'secret-not-passed','FIREBASE_SERVICE_ACCOUNT_JSON':'secret-not-passed','SUPABASE_SERVICE_KEY':'secret-not-passed'}):
            e=safe_env()
            self.assertIn('127.0.0.1:15432',e['DATABASE_URL'])
            self.assertEqual(e['NEO4J_URI'],'bolt://127.0.0.1:17687')
            self.assertEqual(e['GEMINI_API_KEY'],'')
            self.assertEqual(e['FIREBASE_SERVICE_ACCOUNT_JSON'],'')
            self.assertEqual(e['SUPABASE_SERVICE_KEY'],'')
    def test_docker_guard_rejects_wrong_container(self):
        info={'Config':{'Labels':{'com.docker.compose.project':'wrong','com.docker.compose.service':'postgres','smartguard.qa.isolated':'true'}},'NetworkSettings':{'Ports':{'5432/tcp':[{'HostIp':'127.0.0.1','HostPort':'15432'}]}}}
        with patch('subprocess.check_output',side_effect=['abc\n',json.dumps([info])]):
            with self.assertRaises(RuntimeError): docker_guard()
    def test_docker_guard_accepts_expected_mock(self):
        def info(s,i,o): return json.dumps([{'Config':{'Labels':{'com.docker.compose.project':'smartguard_qa_local','com.docker.compose.service':s,'smartguard.qa.isolated':'true'}},'NetworkSettings':{'Ports':{i:[{'HostIp':'127.0.0.1','HostPort':o}]}}}])
        with patch('subprocess.check_output',side_effect=['pg\n',info('postgres','5432/tcp','15432'),'neo\n',info('neo4j','7687/tcp','17687')]): docker_guard()
if __name__=='__main__': unittest.main()
