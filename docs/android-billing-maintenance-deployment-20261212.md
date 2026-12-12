# Android billing maintenance deployment — 2026-12-12

All event timestamps below are UTC. This record contains no tester identity,
credential, purchase token or account approval.

## Reviewed source and required CI

The deployed source is commit
[`4f891a3496daac8c18528f77f856de56247b9c55`](https://github.com/guguqi520/viralquiz-ai/commit/4f891a3496daac8c18528f77f856de56247b9c55).
Its push-triggered
[Native Google Play billing verification run 48853043701](https://github.com/guguqi520/viralquiz-ai/actions/runs/48853043701)
completed successfully before either deployment action. Job `150223363770`
confirmed checkout of that exact commit and passed:

- Deno type-check of the complete Edge Function, including service routes.
- All **98 Node tests**, with zero failures.
- The complete isolated **PostgreSQL 16** fixture sequence: native billing,
  license-test access, reviewer access, scheduler/catalog and the new closed-test
  maintenance delta. The final fixture reported PASS at
  `2026-12-11T18:58:26Z`.

The twelve TypeScript files and the SQL delta were compared byte for byte with
that commit before deployment. Earlier local PGlite checks were supplementary;
the actual PostgreSQL 16 CI result was the deployment gate.

## Scope and deployment

The fix allows a trusted worker to maintain an existing Google test receipt
after its purchase-approval window closes. Eligibility requires the exact token,
owner, product, test environment, durable account binding, valid encrypted token
and provider-backed receipt history. A claim placeholder, account mapping or old
subscription token alone cannot admit a new purchase.

Unknown provider-validated test receipts whose intake approval has closed are
retained as `manual_review`, with the encrypted original notification and
review evidence. They are not marked successfully processed and create no
receipt or entitlement. Provider, database, lease and ownership failures remain
retryable. User purchase readiness and entitlement deadlines remain enforced.

| Deployment item | Verified value |
| --- | --- |
| SQL candidate | [google-play-closed-test-maintenance-v1.sql](../supabase/design/google-play-closed-test-maintenance-v1.sql) |
| SQL SHA-256 | `4eac8012056a145b80481a0616b0815d6a0c13e6ab2fb7abfdd33d8d1ce26dfd` |
| Recorded migration | `20261211190049_google_play_closed_test_receipt_maintenance_v1` |
| Migration applied | `2026-12-11T19:00:49Z` |
| Edge Function | `google-play-billing`, ACTIVE version **5** |
| Edge updated | `2026-12-11T19:01:43.849Z` |
| Actual deployment bundle SHA-256 | `9ba4d3dcbfdb5d59de45bb2119677f63b6179537a695bb3ce16b3d1cef920876` |
| Gateway setting | Existing `verify_jwt=false`; custom user authentication and Google OIDC validation retained |
| Source readback | All twelve deployed files exactly matched the reviewed commit |

Only `worker.ts` and `verification.ts` changed in the Edge source. Their
SHA-256 values are respectively
`733beb5fa60f2a9202b48c31b65b9a5ddabace3a487ea1e64d6eed25017723c3`
and
`3323f5c5ae32ec0f9b5899a2918d8c345d0490e69f7b48ff4be57dd2b14b0a1e`.

The migration's original-function hash guards matched the fresh live preflight.
The existing foundation was not reapplied. No environment variable, catalog,
scheduler, worker switch, purchase gate or account approval was modified.

## Database and access verification

Readback at `2026-12-11T19:01:26.370828Z` matched all four expected function-body
SHA-256 values:

| Function | Actual `prosrc` SHA-256 |
| --- | --- |
| `test_approval_current_v1` | `d66ac2b1501469ed016ca0c48a5c0bb9c4d33ee10a74cbe2ce0df6d0ea4f1e89` |
| `bound_test_receipt_v1` | `bea6107f42775f0ec3639a6ccf5b8a565758ee92cffec1e235219b81fa6d02d4` |
| `vq_google_play_billing_v1` | `682c3f35472a9b27d0d989b70030da8505aabf5c54ef37410a923aac593e13ab` |
| `vq_google_play_worker_v1` | `a4e122661514fa61c61ae9e67c4b60d4735a0d22896f9311e79580e45d7ef1c9` |

The two new helpers have no direct execute grant to PUBLIC, anon, authenticated
or service_role. The existing RPCs remain server-only. All four use a fixed
`search_path=pg_catalog`; the helpers are VOLATILE so checks after lock waits use
current time and visibility.

All fifteen Google Play private tables retain RLS and FORCE RLS, without direct
API-role table access. The added review column has no API column access.
Production, test, Stripe, shared entitlement and maintenance predicate bodies
were unchanged.

Security, performance and health checks were complete before and after
deployment, with identical findings: the existing
[leaked-password-protection warning](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
and informational counts of 65 RLS-without-policy findings, 41 unindexed foreign
keys and 10 unused indexes. This deployment introduced no new finding.

## Natural scheduled reconciliation and closed gates

No manual reconciliation call, fabricated notification or purchase was used.
The first observed post-deployment scheduled call was:

| Observation | Result |
| --- | --- |
| Response time | `2026-12-11T19:02:05Z` |
| Request | Version 5, `POST /functions/v1/google-play-billing/reconcile` |
| HTTP result | **200**, one request, 2,355 ms |
| Database completion | `2026-12-11T19:02:05.411189Z` |
| Cursor | `2026-12-11T19:01:34.481174Z` |
| Readback | `2026-12-11T19:02:23.575844Z`: maintenance healthy; no blocked scan, active lease, error or notification backlog |

Database production `enabled`, `test_enabled` and test-access policy remained
false. Maintenance `worker_enabled` remained true. Device, billing and
reconciliation release-approval flags remained false, with no release evidence.
The reviewed catalog seal remained
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.

Purchases, orders, receipt history, test allowlists, test-access approvals,
refund/replacement fences and review evidence remained empty. The inbox still
contained only the previously completed transport test notification. The
coordinator separately rechecked the existing production/test environment
switches as false; this deployment did not change them.

**No license-test window or production purchasing was opened.** Successful CI,
transport and scheduled maintenance do not establish a completed real purchase,
restore, renewal, expiry or refund acceptance. That interactive acceptance
remains pending.

