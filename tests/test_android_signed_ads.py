"""Exercise candidate approval boundaries with synthetic plans and fake metadata."""
import contextlib
import io
import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch
import zipfile

from tests import test_android_admob_candidate as fixture
from tools import android_signed_ads as gate


class SignedAdvertisingTests(unittest.TestCase):
    def setUp(self):
        self.fixture = fixture.AndroidAdMobCandidate()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.sellers = self.fixture.sellers
        self.output = self.sellers.parent / 'output'
        self.output.mkdir()
        self.export = self.sellers.parent / 'github-env'
        self.review = {'version_code': 10002, 'source_commit': fixture.COMMIT, 'ad_plan': fixture.PRODUCTION}
        self.env = {'VQ_SOURCE_SHA': fixture.COMMIT, 'VQ_ANDROID_VERSION_CODE': '10002',
                    'VQ_ADS_INPUT': 'true', 'VQ_PRODUCTION_PURCHASES': 'true', 'VQ_LICENSE_TEST_PURCHASES': 'false',
                    'VQ_BUILD_EVENT': 'workflow_dispatch', 'VQ_BUILD_REF': 'refs/heads/main',
                    'VQ_ADS_REVIEW': json.dumps(self.review), 'GITHUB_ENV': str(self.export)}

    def test_default_ignores_review_and_cannot_enable_live_ads(self):
        self.env.pop('VQ_ADS_INPUT')
        gate.prepare(self.env, self.sellers)
        values = self.export.read_text().splitlines()
        self.assertEqual(values, ['VQ_ADS_MODE=disabled', 'VQ_ADS_APPROVED=false',
                                  'VQ_ADS_APP_ID=', 'VQ_ADS_UNIT_ID='])

    def test_exact_candidate_must_match_before_any_settings_are_exported(self):
        for changed in [{'VQ_ADS_INPUT': '1'}, {'VQ_BUILD_EVENT': 'push'}, {'VQ_BUILD_REF': 'refs/heads/other'},
                        {'VQ_PRODUCTION_PURCHASES': 'false'}, {'VQ_LICENSE_TEST_PURCHASES': 'true'},
                        {'VQ_SOURCE_SHA': 'f' * 40}, {'VQ_ANDROID_VERSION_CODE': '10003'},
                        {'VQ_ADS_REVIEW': ''}, {'VQ_ADS_REVIEW': '{}'},
                        {'VQ_ADS_REVIEW': json.dumps(dict(self.review, ad_plan={}))},
                        {'VQ_ADS_REVIEW': json.dumps(dict(self.review, version_code=10002.0))},
                        {'VQ_ADS_REVIEW': json.dumps(dict(self.review, extra='not allowed'))},
                        {'VQ_ADS_REVIEW': json.dumps(dict(self.review, ad_plan=dict(fixture.PRODUCTION,
                          viralquizAdMobAppId=fixture.APP+'\nVQ_ADS_MODE=production')))}]:
            with self.subTest(keys=list(changed)):
                with self.assertRaises((ValueError, gate.check.Mismatch)):
                    gate.prepare(dict(self.env, **changed), self.sellers)
                self.assertFalse(self.export.exists())
        self.sellers.write_text('')
        with self.assertRaises(gate.check.Mismatch):
            gate.prepare(self.env, self.sellers)
        self.assertFalse(self.export.exists())

    def test_export_only_validated_public_ids_and_flags(self):
        gate.prepare(self.env, self.sellers)
        self.assertEqual(self.export.read_text().splitlines(), [
            'VQ_ADS_MODE=production', 'VQ_ADS_APPROVED=true',
            'VQ_ADS_APP_ID='+fixture.APP, 'VQ_ADS_UNIT_ID='+fixture.UNIT])

    def test_invalid_review_data_is_never_echoed(self):
        bogus = 'sensitive-value-never-log'
        out, err = io.StringIO(), io.StringIO()
        with patch.dict(os.environ, dict(self.env, VQ_ADS_REVIEW=bogus), clear=True), \
             contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(gate.main(['prepare']), 1)
        self.assertNotIn(bogus, out.getvalue()+err.getvalue())
        self.assertFalse(self.export.exists())

    def test_both_compiled_modes_must_match_and_cannot_claim_ad_display(self):
        for built in [True, False]:
            self.fixture.artifact(built)
            with zipfile.ZipFile(self.fixture.zip) as archive:
                for name in [gate.check.INFO, gate.check.CONFIG, gate.check.MANIFEST]:
                    (self.output / name).write_bytes(archive.read(name))
            receipt = self.output / gate.check.INFO
            before = receipt.read_bytes()
            with self.assertRaises(gate.check.Mismatch):
                gate.verify(dict(self.env, VQ_ADS_INPUT=str(not built).lower()), self.sellers, self.output)
            self.assertEqual(receipt.read_bytes(), before)
            gate.verify(dict(self.env, VQ_ADS_INPUT=str(built).lower()), self.sellers, self.output)
            info = json.loads(receipt.read_text())
            self.assertEqual(info['advertising_mode'], 'production' if built else 'disabled')
            self.assertIs(info['production_ads_compiled'], built)
            self.assertFalse(info['ad_display_verified_by_build'])
            self.assertFalse(info['store_uploaded'])
            self.assertFalse(info['store_submission_ready'])

    def test_manual_only_and_review_precedes_signing_and_postcheck_precedes_upload(self):
        flow = (gate.ROOT / '.github/workflows/android-signed-release.yml').read_text()
        options = flow.split('      production_ads:', 1)[1].split('      version_code:', 1)[0]
        self.assertIn('type: boolean', options)
        self.assertIn('default: false', options)
        self.assertIn('environment: android-release-signing', flow)
        self.assertIn('inputs.production_ads && secrets.ANDROID_ADS_REVIEW', flow)
        self.assertLess(flow.index('tools.android_signed_ads prepare'), flow.index('secrets.ANDROID_UPLOAD_KEYSTORE'))
        self.assertLess(flow.index('jarsigner -verify -strict'), flow.index('tools.android_signed_ads verify'))
        self.assertLess(flow.index('tools.android_signed_ads verify'), flow.index('sha256sum "'))
        self.assertLess(flow.index('sha256sum "'), flow.index('actions/upload-artifact@'))
        for option in ['viralquizAdsMode', 'viralquizEnableProductionAds', 'viralquizAdMobAppId',
                       'viralquizAdMobInterstitialId']:
            self.assertEqual(flow.count('-P'+option+'='), 1)


if __name__ == '__main__':
    unittest.main()
