import unittest
from audit_upstream_corpora import review, rows, R
from prepare_local_dataset import load
class UpstreamTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.s,cls.u,cls.t=review()
    def test_all_main_rows_crossmatch(self):
        self.assertEqual(self.s['url']['main_exact_crossmatch'],1671)
        self.assertEqual(self.s['url']['rows'],19627)
        self.assertEqual(self.s['url']['main_scope'],{'HOST_LISTED':1665,'EXACT_URL':6})
    def test_no_claim_independent_verification(self):
        self.assertTrue(all(not x['score_eligible'] and x['current_threat']=='UNKNOWN' and x['independent_original_csv_match']=='BLOCKED_NO_ORIGINAL_ARCHIVE' for x in self.u))
        self.assertEqual(self.s['approved_count'],0)
    def test_url_dedup_scope_flags(self):
        self.assertEqual(self.s['url']['backend_key_duplicates']['extra_rows'],0)
        self.assertEqual(self.s['url']['flags'],{'HOST_NORMALIZATION_DIFF':165,'UPSTREAM_NON_URL_CHANNEL_REVIEW':4,'SOURCE_OBSERVATION_DATE_MISSING':20})
    def test_sms_no_pool_and_review(self):
        self.assertEqual(self.s['sms']['main_overlap'],448)
        self.assertEqual(self.s['sms']['source_label_conflict_groups'],1)
        self.assertEqual(self.s['sms']['human_gold'],'NOT_VERIFIED')
        self.assertEqual(self.s['sms']['potential_otp_privacy_review_count'],181)
    def test_synthetic_graph_boundaries(self):
        self.assertEqual(self.s['synthetic_graph']['edge_endpoint_check'],'PASS')
        self.assertEqual(self.s['synthetic_graph']['operational_import'],'PROHIBITED_TEST_FIXTURES_ONLY')
        self.assertEqual(self.s['synthetic_qr']['count'],120)
    def test_case_metadata_reference_only(self):
        q=load(R/'addon_case_source_review_batch11.json')['rows']
        self.assertEqual(len(q),11)
        self.assertTrue(all(not x['production_approved'] and x['disposition']=='METADATA_REFERENCE_ONLY_RIGHTS_NOT_GRANTED' for x in q))
    def test_reproducible_sidecars(self):
        self.assertEqual(self.s,load(R/'upstream_corpus_summary.json'))
        self.assertEqual(self.u,load(R/'upstream_url_inventory.json'))
        self.assertEqual(self.t,load(R/'upstream_sms_review_queue.json'))
if __name__=='__main__': unittest.main()
