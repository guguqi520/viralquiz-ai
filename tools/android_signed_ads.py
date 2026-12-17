"""Gate the optional signed Android advertising candidate without signing or serving."""
import json
import os
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

from tools import verify_android_admob_candidate as check

ROOT = Path(__file__).resolve().parents[1]
SELLERS = ROOT / 'app-ads.txt'
OUTPUT = ROOT / 'android-signed-artifacts'


def reviewed_plan(env, sellers):
    """Only the protected environment supplies the exact reviewed release plan."""
    requested = env.get('VQ_ADS_INPUT', 'false')
    check.require(requested in ('true', 'false'), 'ads_input')
    if requested == 'false':
        return ('disabled', '', '')
    check.require(env.get('VQ_BUILD_EVENT') == 'workflow_dispatch' and
                  env.get('VQ_BUILD_REF') == 'refs/heads/main', 'manual_main')
    check.require(env.get('VQ_PRODUCTION_PURCHASES') == 'true' and
                  env.get('VQ_LICENSE_TEST_PURCHASES') == 'false', 'production_candidate')
    review = json.loads(env.get('VQ_ADS_REVIEW', ''), object_pairs_hook=check.unique_object)
    check.require(isinstance(review, dict) and
                  set(review) == {'source_commit', 'version_code', 'ad_plan'}, 'review_fields')
    sha = env.get('VQ_SOURCE_SHA', '')
    version = env.get('VQ_ANDROID_VERSION_CODE', '')
    check.require(re.fullmatch('[a-f0-9]{40}', sha) and review['source_commit'] == sha,
                  'review_commit')
    check.require(re.fullmatch('[1-9][0-9]{0,8}', version) and
                  type(review['version_code']) is int and review['version_code'] == int(version),
                  'review_version')
    plan = check.parse_plan(json.dumps(review['ad_plan']), sellers)
    check.require(plan[0] == 'production', 'review_missing')
    return plan


def prepare(env, sellers):
    mode, app, unit = reviewed_plan(env, sellers)
    # IDs are public SDK identifiers compiled into the app. Only narrowly
    # validated literals may enter the Actions environment. No review document,
    # signing secret, credentials or free-form fields are propagated.
    with Path(env['GITHUB_ENV']).open('a', encoding='utf-8') as stream:
        stream.write(f'VQ_ADS_MODE={mode}\nVQ_ADS_APPROVED={str(mode == "production").lower()}\n'
                     f'VQ_ADS_APP_ID={app}\nVQ_ADS_UNIT_ID={unit}\n')


def verify(env, sellers, artifacts):
    """Compare the exact selected plan with the compiled APK metadata."""
    plan = reviewed_plan(env, sellers)
    config = (artifacts / check.CONFIG).read_text(encoding='utf-8')
    manifest = (artifacts / check.MANIFEST).read_text(encoding='utf-8')
    receipt = artifacts / check.INFO
    info = json.loads(receipt.read_text(encoding='utf-8'), object_pairs_hook=check.unique_object)
    check.require(info.get('source_commit') == env.get('VQ_SOURCE_SHA') and
                  str(info.get('version_code')) == env.get('VQ_ANDROID_VERSION_CODE') and
                  info.get('store_uploaded') is False and info.get('store_submission_ready') is False,
                  'candidate_identity')
    check.check_compiled(plan, info, config, manifest)
    info.update({'advertising_mode': plan[0], 'production_ads_compiled': plan[0] == 'production',
                 'ad_display_verified_by_build': False})
    receipt.write_text(json.dumps(info, indent=2) + '\n', encoding='utf-8')


def main(args):
    try:
        if args == ['prepare']:
            prepare(os.environ, SELLERS)
        elif args == ['verify']:
            verify(os.environ, SELLERS, OUTPUT)
        else:
            raise check.Mismatch('command')
    except (check.Mismatch, ValueError, TypeError, LookupError, OSError, ET.ParseError, RecursionError):
        print('Android advertising plan or compiled evidence failed validation.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
