# Advertisement entitlement backend: read-only audit — 14 December 2026

**Result:** no new backend rule or source-drift blocker was found. The deployed Edge files and all 10 advertisement-related SQL function bodies match the reviewed source. All 31 offline tests passed. This does not establish live ad delivery, real payment acceptance, or a completed free-account/production-permanent-account device journey.

## Scope and observed deployment

- Project: `viralquiz-premium-au`, Sydney (`ap-southeast-2`).
- Baseline: `981710e9686ed7af53d4016649bb34b190a0b1e3`.
- Final policy snapshot: 2026-12-14 17:09:32 AWST (2026-12-14 09:09:32 UTC).
- Live `google-play-billing`: **ACTIVE, version 9**. Its gateway `verify_jwt=false` is paired with mandatory handler-level Supabase Auth verification. The confirmed, non-anonymous, non-deleted and non-banned caller is the only accepted entitlement owner.
- Inspection used project/function/migration metadata, PostgreSQL catalog definitions, ACL/RLS checks, policy reads and aggregate evidence counts. No credentials, personal account identifiers, raw receipts or customer records are included here.
- No remote database write, deployment, grant, refund, payment, release-gate change or provider call was made. Live `ad_entitlement`/billing `context` was not invoked by this audit because their lazy source backfill can write rows.

## Live policies and permissions

| Check | Observed result |
| --- | --- |
| Google production / new test purchases | Both OFF |
| Worker switch / current maintenance / stale notifications | ON / healthy / 0 |
| Existing Google membership catalog | Configured and reviewed |
| Production billing / device / reconciliation acceptance flags | All false; release evidence absent |
| Standalone `general_remove_ads_google` | Production and test OFF; option, seal and review absent |
| Independent test access | Disabled; approval not current |
| Existing general content and billing release controls | Both true; observed only, unchanged |
| Five `ad_entitlements` tables | RLS enabled and forced on all five |
| Direct table access | None for anon, authenticated or service_role |
| Private helper execution | None for anon, authenticated or service_role |
| Public advertisement/billing RPC execution | service_role only; anon and authenticated denied |
| Advertisement function search path | Fixed `pg_catalog` |

A healthy maintenance worker is separate from the production `reconciliation_ready` acceptance flag. Neither worker health nor source deployment opens purchasing or real advertising.

## Business rules verified

1. Google and Stripe month/year permanent sources require independently verified historical payment evidence. Premium expiry, stopping renewal and payment hold do not erase a valid historical permanent source.
2. The three-day Google pass ends exactly 72 hours after the provider completion timestamp. SQL checks and restore preserve that original period; expiry removes its temporary ad protection.
3. Refund, revocation and chargeback handling checks the affected source. Another valid permanent source keeps the account ad-free. Two renewal orders on one Google token and two Stripe invoices on one subscription are covered.
4. The live Stripe writer selects invoice/checkout scope for refund or dispute, while the database requires exactly one suppression scope. A refund of one invoice does not revoke another invoice on the same subscription. Cancellation and failed renewal are excluded from permanent-source revocation.
5. Current review membership suppresses advertisements without creating a permanent paid source. An unverified or unavailable result never becomes an affirmative free-user status.
6. Test and production evidence remain isolated. With new test purchases closed, the precise historical original-72-hour test-pass guard can return unknown when the server test-mode flag is enabled. This does not extend Premium or create production rights. The server secret was not read.
7. Existing permanent rights hide the standalone remove-ads catalog entry and close its purchase gate. A failed benefit lookup closes that standalone gate while preserving the existing membership products.

## Offline verification

- Runtime: Node `24.24.0`, PGlite `0.6.3`, installed from the committed lockfile in a separate worktree.
- **12 Edge tests + 3 SQL-runner tests + 16 PostgreSQL/actual-Edge-to-SQL tests = 31 passed, 0 failed.**
- The 16 SQL cases ran the repository native/reviewer/closed-test fixtures and both real advertisement migrations in disposable PostgreSQL/WASM. Synthetic users and receipts were the only data.
- The local audit copy added 10 equality assertions after migration setup: every resulting function body matched the read-only live export, including both preserved membership delegates. No original test case or business SQL was changed.
- Actual test commands: `node --test mobile/server/ad-entitlements-edge.test.cjs mobile/server/ad-entitlements-sql-runner.test.mjs`; then `node --test mobile/server/ad-entitlements-live-audit.test.mjs` in the isolated audit checkout.
- The second command names a temporary local copy of `ad-entitlements-postgres.test.mjs`; it and raw live source exports are excluded from this commit. The unchanged standard SQL cases can be rerun with `node --test mobile/server/ad-entitlements-postgres.test.mjs` after the locked dependency install.
- These are local verification results, not a claim that a new hosted CI run or real Google/Stripe/device transaction passed.

## Source equality fingerprints

The Edge fingerprints cover each complete UTF-8 file. SQL fingerprints cover the function body with only outside whitespace trimmed; no internal normalization was performed. All listed live/source comparisons passed.

### Edge files

| File | SHA-256 |
| --- | --- |
| `index.ts` | `c4fc397888c31c87349dcca2c81e8cbd02d2fae8c1466a02a390468506f49ea3` |
| `handler.ts` | `7eef27d0d6bb98d985d24acf9fe8a2bd73beab7e9c73f00de00066dc795c33e5` |
| `policy.ts` | `80ee2deff15ddbf46171815a75d329200de6b757168a78bc7ad711496ec84407` |
| `runtime.ts` | `6ccf7b136dd0fea068106b3ccbc14d7194b1f8a62f3c99b962ed6835322115e2` |
| `provider.ts` | `72e2c399f14b21d5dbcbf9621d24b1bc8a55b8c737762741827313444de76863` |
| `transport.ts` | `5f7a379e7155439e9878052001b0256c14bc834c9b9795ebb8bc86cffe8d23da` |
| `crypto.ts` | `0fdc0d000575922c54f3ce8a1db89975d49a903bd9541e494e38bbda761da4ca` |
| `verification.ts` | `572cf822633da1d4e46a877b447f4868a23848e8abe29ccc84618954c8c50ad7` |
| `rtdn.ts` | `bb01413b9a03079ac21400df95bd830b968babd32a7caa5160be765792a3008b` |
| `service.ts` | `99c8e5d694b75b6df9e9021d4f9fe12a367c0bda5f633b251451bad943a1fe5c` |
| `worker.ts` | `93d6b9b7a9eda1c8b80b1b97404c98064d868efe58508866972f75015db1b868` |
| `consumption.ts` | `c68b040bff2e681fd62ae0b631e74c03086c484ed842bd9d7f8b8780398926e6` |

### SQL function bodies

| Function | SHA-256 |
| --- | --- |
| `ad_entitlements.membership_billing_delegate_v1` | `148f03f02966ab4bc6a599422bf75ab33a5fab0175650ffd13c3606cc1f4d01d` |
| `ad_entitlements.membership_worker_delegate_v1` | `ce307e41a23665dca71a342787fe52adf054ccc6eb57f10256c48ad9137ce8d1` |
| `ad_entitlements.refresh_sources_v1` | `bd5f9c09c1d007a1a4fbd71e6170f8f867bb7f570718bc10f943b60e6f7ca8ad` |
| `ad_entitlements.remove_ads_billing_v1` | `c993e0e5ec4ac8dacd23cc62e56dee8053f62c44cd06be97e22ae4187a5c79b1` |
| `ad_entitlements.remove_ads_catalog_v1` | `fa6466ae84b9996b7b30e0791f0b68bce0140d8ca525867157df0be02cefd15a` |
| `ad_entitlements.source_revoked_v1` | `1597349cc66ecc11c2344d8b24f630d171655761101ea2650007bc2103627fa0` |
| `public.vq_ad_entitlement_v1` | `2ecf7df639e64b862b96101de2eb3840f186b9f9ed38df30fdb5caef4d4a907e` |
| `public.vq_ad_google_revoke_v1` | `dbc273bad73acab5bc6ba48d5685c56c60d21d544643361044d8aa636f8860cb` |
| `public.vq_google_play_billing_v1` | `0b825f5b766ce01d2a9c750eb9fe8bc708fd20d49e0e5db326e2224509846dbf` |
| `public.vq_google_play_worker_v1` | `adcf0027e4c2c095170989769ecb859a6a383d8d547c84f6eb8985fe87c8db34` |

### Installed migrations

| Source file | Live migration | Source SHA-256 |
| --- | --- | --- |
| `20261213110000_ad_entitlements_v1.sql` | `20261213133055` (`ad_entitlements_v1`) | `ad31c87ade6c705ce1361ccba0f92df4d4ce5fd0dce0f22dd2f137178ea6ef3c` |
| `20261213110100_remove_ads_billing_v1.sql` | `20261213133122` (`remove_ads_billing_v1`) | `bb7bc9263f5f6a0a85a303d4bf34af778b5433e7dd5e7129e588b431cd274130` |

## Real acceptance still outstanding

- Current aggregate evidence contains one active review entitlement and one current test-pass candidate for the closed-test guard. Neither proves a production permanent-ad-free customer journey.
- Historical positive Google month/year evidence contains 10 test orders and 0 production orders; these are order counts, not account counts or current grants. The observed Stripe live paid month/year period count is 0. Persisted permanent sources and standalone purchases are also 0.
- A real authenticated ordinary-free account and a real production permanent-ad-free account have not been exercised together on a device by this audit. Existing test receipts cannot be used as production membership evidence.
- Real purchase/restore, refund/revocation, provider notifications, account switching and device advertising acceptance remain separate work. No membership was manufactured to satisfy them.
- The standalone SKU has no configured store option, sealed catalog or approval. This audit does not claim that the user can make a real standalone purchase.
- Publisher approval, CMP choices and real AdMob/AdSense display belong to separate browser/native workstreams. The backend response does not include an age field; email confirmation is not age evidence or advertising consent.
- **No production gate was opened.** Existing flags were read and remain outside the scope of this audit.

The companion JSON file contains the same redacted findings and machine-readable fingerprints.
