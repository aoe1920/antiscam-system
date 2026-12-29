"""Regression of audit bookkeeping and frozen fixtures, not release-quality certification."""
import unittest,collections as C
from prepare_local_dataset import QA,N,load,sample,sha
from audit_bank_mapping_batch12 import review
from audit_runtime_batch12 import ner,qr,qr_reference,tlv,VisionService,imagehash
R=QA/'reports/historical'
class Batch12(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.s,cls.rows,cls.catalog=review()
    def test_bank_all_candidate_bins_no_approval(self):
        self.assertEqual(len(self.rows),649)
        self.assertEqual(len({r['bin_candidate'] for r in self.rows}),29)
        self.assertTrue(all(r['bank_id'] is None and not r['production_approved'] and not r['eligible_for_scoring'] and r['route']=='STAGING_ONLY' for r in self.rows))
        self.assertEqual(self.s['alias_rows_resolved'],9)
    def test_bank_holds_and_snapshot(self):
        self.assertEqual(self.s['runtime_holds'],308)
        self.assertEqual(self.s['missing_catalog_bins'],24)
        self.assertEqual(self.s['disposition']['HOLD_SEED_REGEX_REVISION_BANK_FORMAT_SUPPORTED'],19)
        self.assertEqual(self.s['disposition']['HOLD_ACCOUNT_FORMAT_SOURCE_REVIEW'],7)
        self.assertEqual(self.s['snapshot_transfer_unsupported_rows'],4)
        self.assertTrue(all(r['active_db_status']=='NOT_CONFIRMED' and r['account_no_regex'] is None for r in self.catalog))
    def test_bank_outputs_reproduce(self):
        self.assertEqual(self.s,load(R/'bank_mapping_summary_batch12.json'))
        self.assertEqual(self.rows,load(R/'bank_mapping_inventory_batch12.json'))
        self.assertEqual(self.catalog,load(R/'bank_catalog_candidate_batch12.json'))
    def test_ner_audit_reproduces_and_no_label_edit(self):
        x=ner()
        self.assertEqual(x,load(R/'ner_runtime_batch12.json'))
        self.assertEqual(x['mismatch_rows'],119)
        self.assertEqual(x['expected_value_not_found_in_text'],[])
        self.assertEqual(x['labels_changed'],0)
        self.assertEqual(x['status'],'FAIL_NFR2_CONTROLLED_FIXTURE')
    def test_qr_reference_and_actual_metrics_separate(self):
        x=qr()
        self.assertEqual(x,load(R/'vietqr_runtime_batch12.json'))
        self.assertEqual(x['reference_status'],{'match':500})
        self.assertEqual(x['validity'],{'tp':250,'tn':174,'fp':76})
        self.assertEqual(x['field_mismatch_count'],50)
        self.assertEqual(x['labels_changed'],0)
    def test_fixture_313_correct_reason_no_label_change(self):
        row=next(x for x in sample('vietqr')['samples'] if x['id']=='VQR-313')
        d=tlv(row['qr_payload'])
        self.assertFalse(row['expected_valid'])
        self.assertFalse(qr_reference(row['qr_payload'])[0])
        self.assertNotIn('53',d)
        self.assertIn('53',tlv(d['38']))
    def test_recovered_images_exact_hashes(self):
        m=load(N/'ai3_batch12/image_manifest.json')
        self.assertEqual(len(m['files']),120)
        self.assertTrue(all(sha(QA/x['relative_path'])==x['sha256'] and x['data_origin']=='SYNTHETIC' and not x['production_approved'] for x in m['files']))
    def test_decoder_recorded_evidence(self):
        r=load(R/'ai3_qr_decode_batch12.json')
        self.assertEqual(r['images'],120)
        self.assertEqual(r['complete_exact'],120)
        self.assertEqual(r['end_to_end_parse_agreement_count'],120)
        self.assertEqual(r['actual_decoded_count'],100)
    def test_true_phash_derivative_and_rights(self):
        self.assertIsNotNone(imagehash,'Install ImageHash; dHash is not pHash')
        x=load(R/'image_runtime_batch12.json')
        self.assertEqual(x['algorithm'],'imagehash.phash')
        self.assertEqual(x['computed'],104)
        self.assertEqual(x['oversize_rejected'],1)
        self.assertEqual(x['source_rights_unverified'],100)
        d=N/'images'/x['derivative']['file']
        self.assertEqual(sha(d),x['derivative']['sha256'])
        self.assertEqual(VisionService.compute_phash(d.read_bytes()),x['derivative']['hash'])
        self.assertTrue(all(r['pass'] for r in x['hamming_boundary']))
if __name__=='__main__':unittest.main()
