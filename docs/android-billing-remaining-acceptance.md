# Remaining Android license-test acceptance

This runbook continues the authorized remaining acceptance work using the same
historical Google license-test account. The operating window is **90 minutes**.
Production purchasing, the reviewed catalog and global readiness flags remain
unchanged. A prepared operation, local fixture or rendered SQL is not a live
activation or a passed device test.

## Latest 10013 owner checkpoint

The owner has now confirmed **layout, reopening and explicit Restore normal**
on the current 10013 retest. At 14:55:56 UTC on 12 December, the original pass
remained one acknowledged/verified test receipt and one order with unchanged
259200-second period, and server membership was true. Record those three
device results as passed, owner-reported; do not repeat them as unperformed.
The fixed artifact and saved, unsubmitted Production candidate are described
in the [10013 checkpoint](android-10013-owner-acceptance-20261212.md).

Live declined/pending outcomes, actual original-pass expiry/consumption and
repeat purchase remain distinct. The current 10013 window is existing-order
retest only. An active pass masks a no-access assertion for another payment;
prepare a later no-other-membership baseline and separately approved checkout
window without changing the original pass period. The older sequence below
is retained as a runbook, not an instruction to repeat completed purchases.

## Preserve the completed evidence

The 12 December 2026 read-only ledger check found the following existing results:

| Completed scope | Evidence already retained |
| --- | --- |
| Monthly test purchase and acknowledgement | One receipt with verified/paid and acknowledged history |
| Monthly renewal and natural expiry | Seven orders: initial purchase plus six accelerated renewals; later revoked |
| Annual test purchases | Three receipts, all with verified/paid and acknowledged history |
| Annual renewal disabled while the paid period remains valid | Two receipts with 25 verified/paid observations after auto-renewal was disabled |
| Annual refund and revocation | One exact-order fence with matching voided history and completed voided RTDN |
| 10012 free state and member-training denial | Direct owner report; separate from an instrumented Restore or installation trace |

The three-day pass had no purchase or consumption record at that checkpoint.
This run concentrates on the remaining scenarios, rather than repeating the
successful monthly and annual purchases. See the [10007 evidence](android-internal-10007-20261212.md)
and [current checkpoint](android-parallel-checkpoint-20261212.md) for their scope.

## Live checkpoint: first three-day test pass

The coordinating task opened the reviewed 10012 window at
`2026-12-12T13:08:43.569128Z`, expiring exactly 90 minutes later at
`2026-12-12T14:38:43.569128Z`. Independent readback confirmed that production
remained disabled, the reviewed catalog and global acceptance fields were
unchanged, and the single existing approved account was ready for test purchases.

At `2026-12-12T13:15:13.574746Z`, the provider-backed ledger showed one three-day
**test** receipt and one order, acknowledged and verified/paid, with the original
period `2026-12-12T13:11:07.308Z` to `2026-12-15T13:11:07.308Z`: exactly
**259200 seconds**. Test and combined member checks were true; there were no
receipt check failures, queued notifications or manual-review notifications.

The owner reported using only a test card and being able to enter the member
area. The attached member-home screenshot exposed overlapping/cut-off content,
so layout correction and the final candidate's device regression remain open.
That report did not establish an explicit Restore, force-stop/reopen, declined
or pending payment step. Those results remain separate, as does the pass's real
72-hour expiry/consumption observation. No global acceptance flag was changed.

## Prepare the exact window

`tools/google_play_test_window.py` only renders SQL to standard output. It has no
database client, network access, account creation or payment action. Its default
is a read-only preflight:

```sh
python tools/google_play_test_window.py preflight
python tools/google_play_test_window.py snapshot
```

Execute the preflight through the existing authorized server-side connection.
It reports a state hash without disclosing the tester's identity. Require:

- Exactly one historical test account, matching the previous run's single account.
- A confirmed, non-anonymous, non-deleted, non-banned account, currently free.
- Closed production/test/access gates and an expired previous window.
- Valid existing catalog, running worker and healthy reconciliation.

Render `open` with the preflight hash, exact signed artifact SHA-256, hash of the
actual approval/scope record and a fresh UUID v4. None has a guessed default:

```sh
python tools/google_play_test_window.py open \
  --state-sha256 "$VQ_TEST_STATE_SHA256" \
  --build-sha256 "$VQ_TEST_BUILD_SHA256" \
  --approval-sha256 "$VQ_TEST_APPROVAL_SHA256" \
  --run-id "$VQ_TEST_RUN_ID"
python tools/google_play_test_window.py close --run-id "$VQ_TEST_RUN_ID"
```

Review the complete generated SQL before the integration owner executes it.
Opening refuses drift from the preflight, locks the four policy/account tables,
reuses the existing account, appends a new run approval and sets exactly 90
minutes. It preserves old approval rows and all release-policy fields except
`test_enabled`. Its postcondition requires actual test admission readiness. It
does not insert a receipt, order, entitlement or passing acceptance flag.

The published 10012 artifact is a license-test binary. A future production
candidate can be used for the same test only after its reviewed mode contract
explicitly supports server-selected `test` context. Record the build's compiled
mode separately from the authenticated server's selected mode. Both variants
still require the current approved account and a Google test payment instrument;
an ordinary account must remain unable to buy while production is closed.

## One compact device session

The coordinator handles backend snapshots. The tester performs these device
actions in order, within the actual opened deadline. Check the installed version
and the existing Google license account in the Play purchase panel. Every
completed purchase in this session must use a visibly labelled Google test
instrument; stop if an ordinary payment method or charge appears.

| Step | Device action | Required observation and backend snapshot |
| --- | --- | --- |
| 1. Decline | Select the three-day pass with an immediate declining test instrument, or the slow declining instrument. For the slow case, reopen the app while payment is pending, then wait for its decline. | No membership/training access while pending or declined. A pending screen is not a successful purchase. Capture a snapshot at each observed state. |
| 2. First pass | Use the approving test instrument. A slow approving instrument can cover pending-to-purchased in this same successful checkout. Complete **at most one new successful pass purchase**. | No access while pending; afterwards one test-environment pass, acknowledged and verified, current membership and real member-training access. Its stored end minus start must be **259200 seconds**, derived from Google's completion time. |
| 3. Explicit Restore | Open membership settings and tap **Restore purchases** once. Record that the action was actually performed and its result. | Same pass/order count and unchanged original period; current server-authorized membership and member training still accessible. Take another snapshot. |
| 4. Cold start | Use Android App info → **Force stop**, reopen ViralQuiz, and verify sign-in and member-training access. Do not clear app data or uninstall as part of this step. | Saved sign-in and a fresh authoritative membership result. Record the actual force-stop/reopen steps separately from the backend snapshot. |

Product selection and attempt count are operator controls; the existing SQL
policy enforces the account, deadline, catalog/build provenance and receipt
environment, not a per-product quota. An unexpected second successful pass,
different account, unresolved payment or changed catalog stops the sequence for
review. Screenshots or notes must omit credentials, private account/order IDs
and purchase tokens.

Google documents the approving, declining and slow payment instruments in its
[one-time product test guide](https://developer.android.com/google/play/billing/test/one-time).
Its [test setup guide](https://developer.android.com/google/play/billing/test/setup)
explains how to verify the account and distinguish test payment methods. Internal
track membership alone is not proof that a payment is a license test.

## Close and retain the remaining observation

Run the exact-run `close` SQL when the sequence completes, on a stop condition,
or after expiry. It is idempotent and refuses to close a different/newer run.
It disables only test intake and test access while retaining worker maintenance,
the original deadline, account/run history, receipts and all global readiness
flags. Re-run `snapshot`; test admission and membership must be false. The
deadline itself also denies admission even if the two stored switches have not
yet been cleaned up.

The pass's provider-derived 72-hour period must not be shortened to match this
90-minute authorization. After closure, the existing exact-receipt maintenance
path can continue checking it. Its **real 72-hour expiry and consumption remain
a separate timed observation**, and a repeat-purchase checkout requires a later
appropriate test window. Do not replace elapsed real time with a fixture clock
or describe this first-purchase/Restore run as complete pass lifecycle acceptance.

Record device observations as owner-reported unless independent device logs or
screenshots support a stronger evidence class. A backend snapshot alone cannot
prove that Restore was tapped or the Android process was force-stopped. No part
of this runbook sets `device_tests_passed`, `billing_tests_passed` or
`reconciliation_ready` to true.

## Local verification

```sh
python -m unittest tests.test_google_play_test_window -v
node tests/run_google_play_test_window_sql_tests.mjs
```

The SQL runner uses isolated PGlite with its pgcrypto extension; existing local
module locations can be supplied through `VQ_PGLITE_MODULE` and
`VQ_PGLITE_PGCRYPTO_MODULE`. It composes the actual native, reviewer and closed-test
SQL fixtures, then exercises the rendered operations against synthetic accounts:
state drift, an extra account, exact 90-minute admission, preserved history and
production flags, no receipt/grant fabrication, deadline denial, wrong-run close
refusal and repeated closure. These are local SQL checks, not live payment proof.
