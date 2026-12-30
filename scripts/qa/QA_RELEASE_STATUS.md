# Data QA acceptance and release gates — 29/12/2026
**Handoff candidate for the user's private local testing. No production approval, no release signoff.** Raw preserved. Do not commit/publish all contents of this ZIP. All 250 historical case/1013 edge roles reviewed; 194 candidates await authorized review. 0 real scoring-ready/production approved. Keep real data in local staging only.
| Area | QA outcome | Release condition |
|---|---|---|
| Phone 414 / bank 649 / URL 1743 | Structural/provenance review | Per-entity documented approval; 7 alternate IOC holds; historical attribution not a finding of current ownership |
| Bank catalog | 649 candidate BINs; 308 runtime holds (282 missing catalog,26 conflicts including 7 still unresolved) | Team-approved bank catalog/format, typed identity, real isolated integration regression |
| NER 500 | F1 89.59%, 119 mismatch rows | Backend fix, independent gold validation |
| VietQR 500 | 424/500 expected HTTP result; 66 invalid HTTP200 plus 10 invalid HTTP500 | Backend strict parser and API contract; 35 URL fields separate decision |
| PhishVN addon 19627 | 19627/19627 archive matches, 1671 overlaps main | No automatic malicious_domains import; provenance/license ≠ current threat; attribution required |
| SMS addon 2991 | 2991/2991 archived raw/normalized trace, 1095 UNKNOWN, 181 potential OTP privacy reviews | Human labels, privacy, duplicate groups/near-duplicates and split approval; no train/test release |
| Synthetic QR addon | 120 image source checks and decoder outcomes | Local synthetic fixture only |
| Main images 105 | True pHash 104; oversize 1 correctly rejected | 100 qa_real rights/privacy HOLD; no redistribution or blacklist import |
| Graph/risk | Actual unchanged route reproduced 6 discrepancies; Web mapper 10/10 | Backend fixes per PA, typed queries and approved evidence, local browser/DB retest |
| Production | no writes, no approved real items | Explicit authority and policy review; not a QA self-approval |
Past reports with old operational Graph counts / old score 15/68/80 are historical; follow current LOCAL_RUN_GUIDE.md.
## Provenance attribution
PhishVN archived CITATION.cff: Thai Nguyen Vu, *PhishVN: A Time-Stamped Vietnamese URL Phishing Dataset with Impersonation-Scenario Labels and Confidence Tiers*, version 3.1.1, 2026-11-16, DOI 10.17632/b97hxbxtpd.5, CC BY 4.0. QA selected and normalized subset. Attribution/license claims refer to archived source, not live threat certification. Source archive SHA in phishvn_archive_batch13.json.
SMS: archived Vietnamese Quality-Assured SMS Scam Dataset, source repo https://huggingface.co/datasets/trannguyenthaituan/vietnamese_sms_dataset, source revision a90e2bd7e8df2376939658075ba8094dcee488ad, CC BY 4.0 declared in archived README_SOURCE.md; use normalized AI1 2.5.1 subset, no gold claim. See sms_archive_batch13.json. Source licenses do not waive personal-data/third-party rights. 
## Git review
Do not use git add . or stage whole scripts/qa blindly. Candidate contains real identifiers and provenance, images and normalized SMS with remaining privacy flags (private review only). For early submission can share non-sensitive QA code and the brief defect report after manually checking diffs; no dataset publication before review. Reports containing rows/IDs/source links and raw or normalized data are not automatically safe for Git. Separate code-only commit from approved data commit; coordinate if branch has other member's modifications. No commit/push here. 
## After Backend fix
Reproduce depth1–3, depth4/PENDING and type/bank collision in controlled test fixtures, verify real Postgres and Neo4j isolated, browser result score/label/graph, no SOS sent; check NER/VietQR/pHash metrics with revised Backend while keeping historical results. Rebuild projections with updated catalog; record actual changes and new checksums, confirm release scope. Explicit user/team signoff required.
