# Private player feedback recognition — proposed pilot, not active

Owner direction (2026-12-16): reward constructive, verified private feedback with a membership experience; no raffle. Public star ratings, reviews, installations, referrals and advertising engagement must not be rewarded or measured as eligibility.

## Proposed service rules (owner/fulfillment approval pending)

- A genuinely new, verified actionable bug, inaccurate question, translation problem or useful improvement is eligible, including critical feedback. Ordinary support continues regardless of eligibility.
- Proposed recognition: one non-renewing, no-payment three-day Premium experience per verified player in a rolling 30-day period. No draw, guaranteed per-submission prize, payment details, automatic renewal, permanent ad-removal grant or obligation to respond. Do not penalize negative feedback or require a store rating, public post, download, advertisement click or purchase.
- Staff reviews the existing private ticket and independently reproduces/validates it. Use ticket references to deduplicate. Reply privately only if the submitted optional reply address is available. No display of private addresses/identities in PRs or logs. Do not grant rights based merely on an email address or ticket text.
- No automation grants, emails players, changes a subscription, sets entitlement flags, issues codes or modifies production data in this PR.

## Fulfillment release gate

Existing native voucher UI expects store-issued codes; web redemption is not proof of a free cross-platform membership award. Before offering any reward publicly, decide and separately authorize a platform-compliant, server-authoritative entitlement or store-code fulfillment path. Independently assess Google Play and Apple policies, review fraud/duplicate prevention and privacy, and validate on isolated synthetic accounts: verified recipient binding, exactly-once award, expiry, no recurring charge, no account changes, no accidental permanent ad-free source, member ad suppression during valid access, safe restoration and reconciliation, and all web/Android/iOS behavior. Staff needs a private audit trail and explicit approval to award. No live DB change or code issuance until those approvals exist. If no compliant route is available, keep this program inactive.

Proposed future player wording (not included in production UI): “Help improve ViralQuiz with useful, private feedback. Verified contributions may be recognized with a three-day Premium experience, subject to review and eligibility. No purchase, public review, rating or installation reward. No automatic renewal.” Localize the final approved terms in all supported locales before activation.

The public UI in this PR only explains how to give useful private feedback and the optional reply address. Existing ticket intake remains unchanged. See Google Play's [ratings, reviews and installs policy](https://support.google.com/googleplay/android-developer/answer/9898684).
