"""Offline AdSense preparation audit; no network calls or activation.

Configuration and source indicators do not prove approval, consent, member
isolation, deployment, or impressions. Runtime acceptance is a separate gate.
"""
from __future__ import annotations
from html.parser import HTMLParser
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parent
RECORD=re.compile(r"^google\.com,\s*(pub-[0-9]{16}),\s*DIRECT,\s*f08c47fec0942fa0$",re.I)
PUBLISHER="pub-5562307363801558"
AD_UNIT={"name":"VQ_Web_Home_Bottom_v1","slot_id":"3140285063",
         "placement":"home_bottom","format":"auto","full_width_responsive":True}
AD_LOADER=re.compile(r"adsbygoogle\.js|pagead2\.googlesyndication\.com",re.I)
CMP_SOURCE=re.compile(r"fundingchoicesmessages\.google\.com|fundingchoices\.google\.com|\bgooglefc\b|\b__tcfapi\b",re.I)


class AccountMeta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.accounts=[]

    def handle_starttag(self,tag,attrs):
        attributes=dict(attrs)
        if tag=="meta" and attributes.get("name")=="google-adsense-account":
            self.accounts.append(attributes.get("content"))


def public_source_indicators(root:Path)->dict:
    # All currently published HTML/JS entry files live at the site root. Scan
    # them all, not only monetization.js: a separate loader must not be missed.
    # Native, test and documentation sources cannot count as web integration.
    sources={path.name:path.read_text(encoding="utf-8")
             for pattern in ("*.html","*.js") for path in root.glob(pattern)
             if path.is_file() and not path.is_symlink()}
    loaders=sorted(name for name,source in sources.items() if AD_LOADER.search(source))
    cmps=sorted(name for name,source in sources.items() if CMP_SOURCE.search(source))
    member_fields=("ad_entitlement","google-play-billing","isAdFree","activeMembership","verified","checkedAt")
    member_gates=sorted(name for name,source in sources.items()
                        if all(field in source for field in member_fields))
    # These are source-review candidates only. Even a file containing every
    # marker cannot attest to account binding, request ordering or consent.
    return {"ad_loader_sources":loaders,"cmp_sources":cmps,
            "member_entitlement_gate_sources":member_gates}

def audit(root:Path=ROOT)->dict:
    config=json.loads((root/"monetization-config.json").read_text(encoding="utf-8"))
    ads=config.get("adsense") if isinstance(config,dict) else None
    if not isinstance(ads,dict) or type(config.get("schema_version")) is not int or config.get("schema_version")!=1:
        raise ValueError("Unexpected monetization configuration")
    lines=[line.strip() for line in (root/"ads.txt").read_text(encoding="utf-8").splitlines()
           if line.strip() and not line.lstrip().startswith("#")]
    match=RECORD.fullmatch(lines[0]) if len(lines)==1 else None
    publisher=ads.get("publisher_id")
    publisher_matches=bool(match and isinstance(publisher,str)
                           and publisher==match.group(1))
    html=(root/"index.html").read_text(encoding="utf-8")
    meta=AccountMeta();meta.feed(html)
    meta_matches=meta.accounts==["ca-"+PUBLISHER]
    unit=ads.get("ad_unit")
    unit_matches=isinstance(unit,dict) and unit==AD_UNIT and unit.get("full_width_responsive") is True
    indicators=public_source_indicators(root)
    no_ad_loader=not indicators["ad_loader_sources"]
    blockers=[]
    if any(type(ads.get(name)) is not bool for name in ("enabled","site_approved","cmp_ready")):
        blockers.append("invalid_adsense_switch_types")
    if not publisher_matches:blockers.append("publisher_id_mismatch_or_unverified_ads_txt")
    if publisher!=PUBLISHER:blockers.append("publisher_differs_from_prepared_web_account")
    if not meta_matches:blockers.append("homepage_publisher_meta_mismatch")
    if not unit_matches:blockers.append("ad_unit_differs_from_prepared_home_bottom_slot")
    if ads.get("site_approved") is not True:blockers.append("adsense_sites_ready_not_confirmed")
    if ads.get("cmp_ready") is not True:blockers.append("consent_privacy_not_confirmed")
    if not all((root/name).is_file() for name in ("privacy.html","contact.html","about.html")):
        blockers.append("missing_public_policy_pages")
    if no_ad_loader:blockers.append("web_ad_loader_not_integrated")
    else:blockers.append("external_ad_loader_requires_separate_review")
    if not indicators["cmp_sources"]:blockers.append("web_cmp_not_integrated")
    if not indicators["member_entitlement_gate_sources"]:blockers.append("web_member_ad_gate_not_integrated")
    if ads.get("enabled") is True:blockers.append("advertising_already_enabled_requires_review")
    blockers.append("live_approval_consent_and_member_runtime_acceptance_required")
    return {
      "status":"BLOCKED_NO_ADS",
      "audit_scope":"offline_preparation_only",
      "advertising_enabled_in_configuration":ads.get("enabled") is True,
      "publisher_id_matches_existing_ads_txt":publisher_matches,
      "publisher_id_matches_prepared_web_account":publisher==PUBLISHER,
      "homepage_publisher_meta_matches":meta_matches,
      "ad_unit_matches_prepared_home_bottom_slot":unit_matches,
      "prepared_placement":"home_bottom",
      "site_approved_in_configuration":ads.get("site_approved") is True,
      "cmp_ready_in_configuration":ads.get("cmp_ready") is True,
      "ad_loader_absent":no_ad_loader,
      "source_indicators":indicators,
      "blockers":blockers,
      "advertising_activated":False,
      "adsense_live_status_independently_verified":False,
      "consent_runtime_verified":False,
      "member_ad_isolation_runtime_verified":False,
      "note":"No live state is inferred. Configuration and source markers require independent dashboard and runtime acceptance."
    }

if __name__=="__main__":
    print(json.dumps(audit(),ensure_ascii=False,indent=2))
