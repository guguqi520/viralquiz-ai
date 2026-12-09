"""Read-only ViralQuiz AdSense readiness audit, NEVER turns on advertising.

AdSense dashboard Sites 'Ready' and consent setup must be confirmed
independently before any code is added. No ad impressions or network calls.
"""
from __future__ import annotations
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parent
RECORD=re.compile(r"^google\.com,\s*(pub-[0-9]{16}),\s*DIRECT,\s*f08c47fec0942fa0$",re.I)

def audit(root:Path=ROOT)->dict:
    config=json.loads((root/"monetization-config.json").read_text(encoding="utf-8"))
    ads=config.get("adsense") if isinstance(config,dict) else None
    if not isinstance(ads,dict) or config.get("schema_version")!=1:
        raise ValueError("Unexpected monetization configuration")
    lines=[line.strip() for line in (root/"ads.txt").read_text(encoding="utf-8").splitlines()
           if line.strip() and not line.lstrip().startswith("#")]
    match=RECORD.fullmatch(lines[0]) if len(lines)==1 else None
    publisher=ads.get("publisher_id")
    publisher_matches=bool(match and isinstance(publisher,str)
                           and publisher==match.group(1))
    html=(root/"index.html").read_text(encoding="utf-8")
    js=(root/"monetization.js").read_text(encoding="utf-8")
    no_ad_loader=("adsbygoogle.js" not in html and "adsbygoogle.js" not in js and
                  "pagead2.googlesyndication.com" not in html and
                  "pagead2.googlesyndication.com" not in js)
    blockers=[]
    if not publisher_matches:blockers.append("publisher_id_mismatch_or_unverified_ads_txt")
    if ads.get("site_approved") is not True:blockers.append("adsense_sites_ready_not_confirmed")
    if ads.get("cmp_ready") is not True:blockers.append("consent_privacy_not_confirmed")
    if not all((root/name).is_file() for name in ("privacy.html","contact.html","about.html")):
        blockers.append("missing_public_policy_pages")
    if not no_ad_loader:blockers.append("external_ad_loader_requires_separate_review")
    if ads.get("enabled") is True:blockers.append("advertising_already_enabled_requires_review")
    return {
      "status":"BLOCKED_NO_ADS",
      "publisher_id_matches_existing_ads_txt":publisher_matches,
      "site_approved_in_configuration":ads.get("site_approved") is True,
      "cmp_ready_in_configuration":ads.get("cmp_ready") is True,
      "ad_loader_absent":no_ad_loader,
      "blockers":blockers,
      "advertising_activated":False,
      "adsense_live_status_independently_verified":False,
      "note":"AdSense dashboard must be reviewed separately; code flags are not evidence."
    }

if __name__=="__main__":
    print(json.dumps(audit(),ensure_ascii=False,indent=2))
