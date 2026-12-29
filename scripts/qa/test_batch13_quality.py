"""Evidence regression checks. A passing test here does NOT mean known backend defects passed."""
import unittest
from prepare_local_dataset import QA,load
R=QA/'reports/historical'
class Batch13Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runtime=load(R/'contract_runtime_batch13.json')
        cls.url=load(R/'phishvn_archive_batch13.json')
        cls.sms=load(R/'sms_archive_batch13.json')
    def test_scope(self):
        self.assertEqual(self.runtime['db'],'NOT_RUN')
        self.assertEqual(self.runtime['web_android'],'NOT_RUN')
        self.assertEqual(self.runtime['production_writes'],0)
        self.assertTrue(self.runtime['network_disabled'])
    def test_score_evidence(self):
        rows={r['id']:r for r in self.runtime['scoring']['rows']}
        self.assertEqual(len(rows),10)
        self.assertEqual({k for k,v in rows.items() if not v['pass']},{'APPROVED_2','APPROVED_3','PHONE_VS_BANK_COLLISION','BANK_CODE_COLLISION','DOMAIN_TYPE_CONTRACT','FORMATTED_ACCOUNT'})
        for k,score,d,p in [('APPROVED_2',56,2,80),('APPROVED_3',68,3,50)]:
            a=rows[k]['actual'];self.assertEqual((a['credit_score'],a['graph_depth'],a['graph_penalty'],a['risk_level'],a['trigger_sos']),(score,d,p,'CAUTION',False))
            self.assertEqual(rows[k]['expected']['risk_level'],'CRITICAL')
            self.assertGreater(rows[k]['graph_violation_nodes'],0)
    def test_qr_http_evidence(self):
        r=self.runtime['vietqr_http']
        self.assertEqual((r['count'],r['pass'],r['fail']),(500,424,76))
        self.assertEqual(r['http_counts'],{'200':316,'400':174,'500':10})
        self.assertTrue(all(x['expected_http']==400 for x in r['rows'] if x['actual_http']==500))
    def test_multipart(self):
        self.assertEqual(self.runtime['qr_image_http']['http_counts'],{'200':100,'400':22})
        self.assertEqual(self.runtime['qr_image_http']['fail'],0)
        self.assertEqual(self.runtime['phash_http']['http_counts'],{'200':104,'413':1})
        self.assertEqual(self.runtime['phash_http']['fail'],0)
        self.assertEqual(self.runtime['phash_algorithm'],'imagehash.phash')
    def test_url_provenance(self):
        self.assertEqual(self.url['archive_manifest_verified'],14)
        self.assertEqual(self.url['exact_relevant_fields_count'],19627)
        self.assertEqual(self.url['mismatch_rows'],0)
        self.assertFalse(self.url['production_approved'])
    def test_sms_provenance(self):
        self.assertEqual(self.sms['manifest_entries_verified'],93)
        self.assertEqual(self.sms['matched_fields']['original_content_sha'],2991)
        self.assertEqual(self.sms['mismatch_rows'],0)
        self.assertEqual(self.sms['target_labels'],{'CLEAN':1896,'UNKNOWN':1095})
        self.assertEqual(self.sms['human_gold'],'NOT_VERIFIED')
        self.assertFalse(self.sms['production_approved'])
    def test_web_mapper_not_browser(self):
        d=load(R/'web_projection_batch13.json')
        self.assertEqual((d['checks'],d['passed']),(10,10))
        self.assertEqual(d['web_browser'],'NOT_RUN')
        self.assertEqual(d['production_writes'],0)
    def test_nonpromotion(self):
        h=load(R/'historical_evidence_inventory.json')['summary']
        self.assertEqual(h['production_approved'],0)
        self.assertEqual(h['scoring_enabled'],0)
        self.assertEqual(h['edge_review_states']['REVIEW_CANDIDATE'],194)
        self.assertEqual(h['ioc_review_states']['HOLD_ALTERNATE_SOURCE_REVIEW'],7)
if __name__=='__main__':unittest.main()
