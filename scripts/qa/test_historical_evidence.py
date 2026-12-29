"""Offline QA tests; scoring class executed from original Backend AST, no database or service imports."""
import ast, unittest
from enum import Enum
from types import SimpleNamespace
from typing import Optional, Tuple
from prepare_local_dataset import ROOT, QA, load, sample
from audit_historical_evidence import build_audit, candidate_manifest
def extract_class(path,name,ns):
    tree=ast.parse(path.read_text(encoding='utf-8'))
    cls=next(x for x in tree.body if isinstance(x,ast.ClassDef) and x.name==name)
    exec(compile(ast.Module(body=[cls],type_ignores=[]),str(path),'exec'),ns)
    return ns[name]
class AuditTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.d=build_audit()
    def test_complete_inventory(self):
        self.assertEqual(self.d['summary']['ioc_counts'],{'phone':414,'bank':649,'url':1743})
        self.assertEqual(self.d['summary']['cases'],250)
        self.assertEqual(self.d['summary']['edges'],1013)
        self.assertEqual(self.d,load(QA/'reports/historical/historical_evidence_inventory.json'))
    def test_no_approval(self):
        for k in ('iocs','edges'):
            for r in self.d[k]:
                self.assertIs(r['production_approved'],False)
                self.assertIs(r['eligible_for_scoring'],False)
                self.assertEqual(r['current_threat_status'],'UNKNOWN')
        self.assertTrue(all(not x['production_approved'] for x in self.d['cases']))
    def test_collateral_excluded(self):
        held=[r for r in self.d['edges'] if r['review_status']=='HOLD_COLLATERAL_RISK']
        self.assertGreaterEqual(len(held),25)
        self.assertEqual(sum(r['case_id']=='CASE-REAL-0029' for r in held),3)
        self.assertIn('COMPROMISED_ACCOUNT_VICTIM',{r['entity_role'] for r in held})
        self.assertIn('THIRD_PARTY_MERCHANT_ACCOUNT',{r['entity_role'] for r in held})
        states={r['review_status'] for r in self.d['edges']}
        self.assertTrue({'HOLD_CHANGED_CONTROL','HOLD_INVESTIGATION_ONLY','HOLD_COLLECTIVE_EVIDENCE','HOLD_SOURCE_AMBIGUITY'} <= states)
        self.assertTrue(all(r['historical_scam_status']=='CONFIRMED' for r in self.d['edges'] if r['review_status']=='REVIEW_CANDIDATE'))
    def test_unreviewed_not_confirmed(self):
        self.assertTrue(all(x['historical_scam_status']=='REPORTED' for x in self.d['edges'] if not x['reviewed_at']))
    def test_candidate_manifest(self):
        m=load(QA/'reports/historical/candidate_manifest.json')
        self.assertEqual(m,candidate_manifest(self.d))
        expected={r['edge_id'] for r in self.d['edges'] if r['review_status']=='REVIEW_CANDIDATE'}
        self.assertEqual({r['edge_id'] for r in m['candidates']},expected)
        self.assertEqual(m['candidate_count'],len(expected))
        self.assertEqual(m['approval_count'],0)
        for r in m['candidates']:
            self.assertFalse(r['eligible_for_scoring'])
            self.assertFalse(r['production_approved'])
            self.assertIn('AUTHORIZED_REVIEW_NOT_SIGNED',r['blockers'])
    def test_legacy_reference_identity(self):
        g=sample('graph')
        n={r['node_id']:r for r in g['nodes']}
        e={r['edge_id']:r for r in g['edges']}
        raw={k:{r['id']:r for r in sample(k)} for k in ('phone','bank')}
        for r in self.d['iocs']:
            if r['ref_basis']!='LEGACY_ID_IDENTITY_SAME_SOURCE': continue
            original=raw[r['dataset']][r['id']]
            for eid in r['graph_edge_refs']:
                edge=e[eid]; target=n[edge['target_node_id']]
                self.assertEqual(target['dataset_ref']['sample_id'],r['id'])
                self.assertEqual(edge['source_url'],original['source_url'])
                self.assertEqual(target['properties']['value'],original['phone' if r['dataset']=='phone' else 'account_number'])
                if r['dataset']=='bank':
                    self.assertEqual(target['properties']['bank'].casefold(),original['bank'].casefold())
    def test_batch03_identity_collisions(self):
        graph=sample('graph')
        nodes={n['node_id']:n for n in graph['nodes']}
        def selected(cid,value):
            return [(e,nodes[e['node_id']]) for e in self.d['edges']
                    if e['case_id']==cid and nodes[e['node_id']]['properties'].get('value')==value]
        for case,value in [('CASE-REAL-0012','0783414444'),('CASE-REAL-0017','0868668488')]:
            pairs=selected(case,value)
            self.assertEqual({e['node_type'] for e,n in pairs},{'PhoneNumber','BankAccount'})
            self.assertEqual(len({e['node_id'] for e,n in pairs}),2)
            self.assertTrue(all(e['historical_scam_status']=='REPORTED' for e,n in pairs))
        pairs=selected('CASE-REAL-0024','60274444')
        self.assertEqual(len(pairs),2)
        self.assertEqual({n['properties']['bank']:e['entity_role'] for e,n in pairs},
                         {'VietBank':'POLICE_REPORTED_ADVERTISED_ACCOUNT',
                          'VietinBank':'POLICE_REPORTED_RECEIVING_ACCOUNT'})
        self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY' and not e['eligible_for_scoring']
                            for e,n in pairs))
    def test_batch04_hold_and_source_roles(self):
        bycase=lambda cid:[e for e in self.d['edges'] if e['case_id']==cid]
        self.assertEqual(len(bycase('CASE-REAL-0029')),3)
        self.assertTrue(all(e['entity_role']=='POSSIBLE_VICTIM_OR_COMPROMISED_ACCOUNT'
                            and e['review_status']=='HOLD_COLLATERAL_RISK' and not e['eligible_for_scoring']
                            for e in bycase('CASE-REAL-0029')))
        self.assertEqual(len(bycase('CASE-REAL-0036')),41)
        self.assertTrue(all(e['review_status']=='HOLD_COLLECTIVE_EVIDENCE'
                            and not e['eligible_for_scoring'] for e in bycase('CASE-REAL-0036')))
        self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY'
                            for e in bycase('CASE-REAL-0030')))
        for cid,count in [('CASE-REAL-0025',4),('CASE-REAL-0026',2)]:
            rows=bycase(cid)
            self.assertEqual(len(rows),count)
            self.assertEqual(sum(e['entity_role']=='POLICE_REPORTED_ADVERTISED_ACCOUNT' for e in rows),count//2)
            self.assertEqual(sum(e['entity_role']=='POLICE_REPORTED_RECEIVING_ACCOUNT' for e in rows),count//2)
    def test_batch05_evidence_separation(self):
        bycase=lambda cid:[e for e in self.d['edges'] if e['case_id']==cid]
        rows=bycase('CASE-REAL-0046')
        exact=[e for e in rows if e['node_type']=='URL']
        self.assertEqual(len(exact),1)
        self.assertEqual(exact[0]['entity_role'],'POLICE_REPORTED_EXACT_SCAM_URL')
        self.assertFalse(exact[0]['graph_compatible'])
        self.assertFalse(exact[0]['eligible_for_scoring'])
        cases={'CASE-REAL-0060':1,'CASE-REAL-0064':2,'CASE-REAL-0067':1,'CASE-REAL-0069':2}
        for cid,count in cases.items():
            self.assertEqual(sum(e['review_status']=='HOLD_COLLATERAL_RISK' for e in bycase(cid)),count)
        rows=bycase('CASE-REAL-0058')
        self.assertEqual(len(rows),15)
        self.assertEqual(sum(e['review_status']=='HOLD_COLLATERAL_RISK' for e in rows),4)
        self.assertEqual(sum(e['review_status']=='HOLD_CHANGED_CONTROL' for e in rows),1)
        self.assertEqual(sum(e['review_status']=='REVIEW_CANDIDATE' for e in rows),10)
        self.assertEqual(sum(e['entity_role']=='SCAM_REQUESTED_ACCOUNT_NO_RECEIPT'
                             and e['review_status']=='HOLD_COLLECTIVE_EVIDENCE'
                             for e in bycase('CASE-REAL-0062')),1)
    def test_batch06_historical_roles(self):
        bycase=lambda n:[e for e in self.d['edges'] if e['case_id']==f'CASE-REAL-{n:04d}']
        self.assertEqual({e['review_status'] for e in bycase(71)},
                         {'HOLD_CHANGED_CONTROL','HOLD_COLLATERAL_RISK'})
        self.assertEqual({e['review_status'] for e in bycase(74)},
                         {'HOLD_CHANGED_CONTROL','HOLD_SOURCE_AMBIGUITY','REVIEW_CANDIDATE'})
        self.assertTrue(all(e['review_status']=='REVIEW_CANDIDATE' for e in bycase(76)))
        self.assertEqual(sum(e['review_status']=='HOLD_COLLECTIVE_EVIDENCE' for e in bycase(77)),3)
        self.assertTrue(all(e['review_status']=='HOLD_CHANGED_CONTROL' for e in bycase(78)))
        self.assertTrue(all(e['review_status']=='HOLD_COLLATERAL_RISK' for e in bycase(80)))
        self.assertEqual({e['node_type'] for e in bycase(83)},{'PhoneNumber','BankAccount'})
        self.assertEqual(len({e['node_id'] for e in bycase(83)}),3)
        self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY' for n in (81,83,84) for e in bycase(n)))
    def test_batch07_source_roles_and_reassignment(self):
        bycase=lambda n:[e for e in self.d['edges'] if e['case_id']==f'CASE-REAL-{n:04d}']
        for n in (85,86,87,88,89,93,100,105,106,118):
            self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY' for e in bycase(n)))
        self.assertEqual(len(bycase(88)),6)
        self.assertEqual(len(bycase(89)),3)
        self.assertFalse({e['node_id'] for e in bycase(88)} & {e['node_id'] for e in bycase(89)})
        self.assertTrue(all(e['review_status']=='HOLD_COLLATERAL_RISK' for n in (98,107,115) for e in bycase(n)))
        self.assertTrue(all(e['review_status']=='HOLD_CHANGED_CONTROL' for n in (99,111) for e in bycase(n)))
        self.assertEqual(next(e for e in bycase(92) if e['node_type']=='Domain')['review_status'],'HOLD_SOURCE_AMBIGUITY')
        self.assertEqual(sum(e['review_status']=='HOLD_SOURCE_AMBIGUITY' for e in bycase(101)),1)
        self.assertEqual(next(e for e in bycase(114) if e['node_type']=='PhoneNumber')['review_status'],'HOLD_CHANGED_CONTROL')
        self.assertEqual(sum(e['entity_role']=='WALLET_REGISTRATION_FOR_PROCEEDS' for e in bycase(117)),3)
    def test_batch08_roles_and_source_conflicts(self):
        bycase=lambda n:[e for e in self.d['edges'] if e['case_id']==f'CASE-REAL-{n:04d}']
        for n in (124,133,134,135,136,139,142,152,159):
            self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY' for e in bycase(n)))
        self.assertEqual(len(bycase(152)),15)
        self.assertTrue(all(e['review_status']=='HOLD_COLLATERAL_RISK' for n in (123,138,145,146,148,150,160) for e in bycase(n)))
        self.assertEqual(sum(e['review_status']=='HOLD_CHANGED_CONTROL' for e in bycase(126)),2)
        self.assertEqual(sum(e['review_status']=='HOLD_CHANGED_CONTROL' for e in bycase(127)),2)
        self.assertEqual(sum(e['review_status']=='HOLD_SOURCE_AMBIGUITY' for e in bycase(144)),1)
        self.assertEqual(sum(e['review_status']=='HOLD_SOURCE_AMBIGUITY' for e in bycase(170)),1)
        self.assertEqual(sum(e['review_status']=='HOLD_SOURCE_AMBIGUITY' for e in bycase(172)),1)
        self.assertEqual({e['review_status'] for e in bycase(162)},{'HOLD_CHANGED_CONTROL','HOLD_COLLATERAL_RISK'})
        self.assertEqual(sum(e['entity_role']=='PHONE_REMITTANCE_RECIPIENT' for e in bycase(169)),2)
        self.assertEqual(sum(e['entity_role']=='OUTGOING_NO_RECEIPT_ACCOUNT' for e in bycase(156)),1)
    def test_batch09_role_separation(self):
        bycase=lambda n:[e for e in self.d['edges'] if e['case_id']==f'CASE-REAL-{n:04d}']
        self.assertEqual(len(bycase(179)),42)
        self.assertTrue(all(e['review_status']=='HOLD_INVESTIGATION_ONLY' for e in bycase(179)))
        for n in (203,):
            self.assertTrue(all(e['review_status']=='HOLD_SOURCE_AMBIGUITY' for e in bycase(n)))
        for n in (205,235,237,241,247,248):
            self.assertTrue(all(e['review_status']=='HOLD_COLLATERAL_RISK' for e in bycase(n)))
        self.assertEqual(next(e for e in bycase(195) if e['node_type']=='URL')['entity_role'],'EXACT_URL_PATH_ONLY')
        self.assertEqual(sum(e['entity_role']=='WALLET_REGISTRATION_FOR_PROCEEDS' for e in bycase(238)),1)
        self.assertEqual(sum(e['review_status']=='HOLD_CHANGED_CONTROL' for e in bycase(236)),2)
    def test_batch10_original_recovery(self):
        from collections import Counter
        bycase=lambda n:[e for e in self.d['edges'] if e['case_id']==f'CASE-REAL-{n:04d}']
        recovered=[e for n in (30,162,210,222,234) for e in bycase(n)]
        self.assertEqual(len(recovered),16)
        self.assertEqual(Counter(e['review_status'] for e in recovered),{'HOLD_INVESTIGATION_ONLY':2,'HOLD_CHANGED_CONTROL':5,'HOLD_COLLATERAL_RISK':8,'REVIEW_CANDIDATE':1})
        self.assertTrue(all(e.get('source_access_basis') in ('ORIGINAL_INDEXED_ARTICLE_BODY','ORIGINAL_PDF_INDEXED_TEXT_LINES') for e in recovered))
        self.assertEqual(self.d['summary']['case_review_states'],{'EDGE_ROLE_REVIEWED':250})
        self.assertNotIn('PENDING_SOURCE_ROLE_REVIEW',self.d['summary']['edge_review_states'])
    def test_batch10_direct_ioc_nonpromotion(self):
        from collections import Counter
        d=load(QA/'reports/historical/direct_ioc_reviews.json')['rows']
        self.assertEqual(len(d),191)
        self.assertEqual(Counter(r['evidence_basis'] for r in d),{'ORIGINAL_BODY_LINES':158,'ORIGINAL_INDEXED_EXCERPT':26,'ALTERNATE_OFFICIAL_SOURCE':7})
        self.assertEqual(Counter(r['review_status'] for r in d),{'HOLD_INVESTIGATION_ONLY':183,'HOLD_SOURCE_AMBIGUITY':1,'HOLD_ALTERNATE_SOURCE_REVIEW':7})
        rows=[r for r in self.d['iocs'] if 'direct_source_review' in r]
        self.assertEqual(len(rows),191)
        self.assertTrue(all(not r['graph_edge_refs'] and r['historical_scam_status']=='REPORTED' and not r['eligible_for_scoring'] for r in rows))
        self.assertNotIn('PENDING_SOURCE_ROLE_REVIEW',self.d['summary']['ioc_review_states'])
        self.assertEqual(self.d['summary']['ioc_review_states']['UPSTREAM_HISTORICAL_LABEL_ONLY'],1671)

    def test_backend_scoring_original_defaults(self):
        base=ROOT/'backend/app'
        risk=extract_class(base/'schemas/verification.py','RiskLevel',{'Enum':Enum})
        config=SimpleNamespace(get_all=lambda:{})
        ns={'Optional':Optional,'Tuple':Tuple,'RiskLevel':risk,'PenaltyBreakdown':SimpleNamespace,'ConfigRepository':config}
        sc=extract_class(base/'services/scoring_service.py','ScoringService',ns)
        tr=ast.parse((base/'services/graph_service.py').read_text(encoding='utf-8'))
        graph=next(x for x in tr.body if isinstance(x,ast.ClassDef) and x.name=='GraphService')
        penalties=ast.literal_eval(next(x.value for x in graph.body if isinstance(x,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='DEPTH_PENALTY' for t in x.targets)))
        self.assertEqual(penalties,{1:100.0,2:80.0,3:50.0})
        for depth,expected_score,expected_level,expected_sos in [(0,100,'SAFE',False),(1,15,'CRITICAL',True),(2,68,'CRITICAL',True),(3,80,'CRITICAL',True)]:
            with self.subTest(depth=depth):
                score,level,p,sos=sc.calculate_score(s_g=penalties.get(depth,0),graph_depth=depth)
                self.assertEqual((score,level.value,sos),(expected_score,expected_level,expected_sos))
                self.assertEqual(p.graph_penalty,penalties.get(depth,0))
if __name__=='__main__': unittest.main()
