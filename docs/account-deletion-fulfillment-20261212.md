# Disposable account deletion: completed live acceptance

Recorded on 12 December 2026, UTC+8. The owner explicitly approved the exact
privately allowlisted disposable fixture, three marked synthetic training rows,
normal product reset, permanent deletion and one completion notice to the same
controlled alias. This approval does not cover any other account or payment gate.

## Observed results

| Step | Live result |
| --- | --- |
| Isolated training setup | Exactly one synthetic session, unanswered item and review row; no membership, purchase, earned progress or question-bank mutation |
| Normal training reset | Product confirmation changed sessions/items/review from 1/1/1 to 0/0/0; Auth/profile/false-consent/real free-game round each remained one |
| New request | Ordinary product intake at 15:56:10 UTC; the existing authorized operator started the exact request at 15:56:26 UTC |
| Permanent deletion | Reviewed fixed-identity transaction succeeded; Auth, identities, sessions, refresh records, profile, consent, gameplay and remaining training/rate records became zero |
| Original session | Retained until the access check: protected request returned 401; Auth returned 403 / `user_not_found`; normal account restoration returned to signed-out UI |
| Completion notice | One reviewed message sent at 15:58:53 UTC; correct sender, controlled recipient, exact body and INBOX delivery verified |
| Queue completion | Existing operator used normal UI only after cleanup and delivery; request became completed at 15:59:24 UTC with both truthful confirmations |
| Earlier withdrawal | Cancelled receipt kept its original timestamps, status and two events; account references were unlinked as intended |

The reset exposed a separate usability defect: the success message was erased by
the following progress refresh. The App audit repairs that feedback separately;
the live database before/after counts establish that the deletion itself worked.

## Evidence limits

This was a live browser/product and server check, not an Android device rerun.
The synthetic training rows are deletion fixtures, not natural completed learning.
The earlier free game was created through normal play. Private identity bindings,
mail identifiers and credentials are excluded from this document.

The guarded transaction verified refresh-token removal through the original
session IDs. No separate refresh-token request was submitted after deletion:
Auth rejected the deleted user first. This does not claim immediate revocation of
every stateless JWT. Server-side user checks rejected the original protected access.

Minimal deletion receipts and processing events remain under the disclosed
90-day-after-completion/withdrawal retention and bounded routine-cleanup policy.
Platform security logs and the controlled inbox are not claimed erased. The owner
and original Google Play purchase-test accounts were outside the deletion scope.
No production, real charging or test-window setting was changed by this acceptance.

## Reviewed transaction identities

- Synthetic setup SHA-256: `4fc725c8ca28664f35f91abdc29c6e980490244526f0a74ff723e1adc46ea242`.
- Guarded deletion SHA-256: `6361ee853e0759fefb5dbe061616fc08e76cf2e6b0f6bdd95213204a0a634d80`.
- Live final snapshot: `2026-12-12T15:59:34.972509+00:00`.

These are template hashes. Execution bound the single private UUID, exact email,
creation timestamp and exact new request; schema drift or unexpected relationships
would abort the transaction. The procedure did not relax constraints, force-delete
billing records or write successful request states through SQL.
