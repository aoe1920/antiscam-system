"""QA packaging regression controls; mocks only, no real API or database."""
import contextlib,io,json,sys,unittest
from unittest.mock import patch
import smoke_local_api as smoke
from local_env_guard import safe_env
class PackagingTests(unittest.TestCase):
    def test_memory_limits(self):
        with patch.dict('os.environ',{'OPENBLAS_NUM_THREADS':'99','OMP_NUM_THREADS':'99','MKL_NUM_THREADS':'99'}):
            env=safe_env()
            self.assertEqual([env[k] for k in ('OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS')],['1']*3)
    def test_synthetic_display_only(self):
        stdout=io.StringIO()
        with patch.object(sys,'argv',['smoke','--show-synthetic-values']),patch.object(smoke,'req',side_effect=AssertionError('unexpected request')),patch.object(smoke,'docker_guard',side_effect=AssertionError('unexpected Docker')),contextlib.redirect_stdout(stdout):
            smoke.main()
        d=json.loads(stdout.getvalue());self.assertNotIn('historical_graph_inputs',d)
        self.assertEqual(d['synthetic_bank_smoke_by_depth'],{str(k):v for k,v in smoke.SMOKE_VALUES.items()})
    def test_all_depth_checks_report_failures(self):
        depth_of={v:k for k,v in smoke.SMOKE_VALUES.items()}
        def req(path,body=None):
            if path.startswith('/keepalive'):return {'postgres':'awake','neo4j':'awake'}
            if path.startswith('/api/v1/graph/'):
                v=smoke.urllib.parse.parse_qs(smoke.urllib.parse.urlsplit(path).query)['entity_value'][0]
                d=depth_of.get(v,0)
                return {'message':'Neo4j','data':{'elements':{'nodes':[{'data':{'type':'ScamReport','is_violation':True}}] if d else [],'edges':[{}]*d}}}
            if path.endswith('/url'):return {'success':True}
            if path.endswith('/vietqr'):
                q=next(x for x in smoke.sample('vietqr')['samples'] if x['expected_valid'] and x['qr_payload'].startswith('000201'))
                return {'success':True,'data':q['expected']}
            d=depth_of.get(body['value'],0)
            return {'data':{'risk_level':'CRITICAL' if d==1 else 'CAUTION' if d else 'SAFE','graph_depth':d,'credit_score':{0:100,1:15,2:56,3:68}[d],'penalties':{'graph_penalty':{0:0,1:100,2:80,3:50}[d],'community_penalty':60 if d else 0},'trigger_sos':d==1}}
        stdout=io.StringIO()
        with patch.object(sys,'argv',['smoke','--expect-synthetic-smoke']),patch.object(smoke,'req',side_effect=req),patch.object(smoke,'docker_guard'),contextlib.redirect_stdout(stdout):
            with self.assertRaisesRegex(SystemExit,'1'):smoke.main()
        out=json.loads(stdout.getvalue());self.assertEqual(out['status'],'LOCAL_API_SMOKE_FAIL')
        checks=[r for r in out['checks'] if r['check'].startswith('synthetic_score_')]
        self.assertEqual([r['pass'] for r in checks],[True,False,False])
        self.assertEqual([r['actual']['credit_score'] for r in checks],[15,56,68])
if __name__=='__main__':unittest.main()
