# Android membership recovery latency

## Problem and evidence

The reported Restore / “Checking membership…” wait was approximately 5–15
seconds. This change addresses avoidable work in the client pipeline; it does
not claim a measured reduction on a device. The implementation starts from
main commit `6722f89`, preserving its shared native membership presentation.

There are two relevant display paths:

- The native shell's **“Checking membership…”** comes from
  `native-member-state.js`. It makes a protected membership read independently
  of the Premium library helper. Each receipt progress or completion event
  previously invalidated and aborted the current request. Two events during
  one pending read reproduced three requests and two aborts with controlled
  local responses.
- The Premium library's **“Checking your membership…”** uses
  `native-membership.js`. After an initial rejection it previously waited for
  the entire Restore before retrying the protected read. Receipt verification
  was serial, and an early failure could prevent a later current receipt from
  being checked.

The Account page also ran its legacy membership read for every receipt event
and, after manual Restore, ran the legacy and shared membership readers in
sequence. The shared shell already owns the visible membership status there.

## Changes

`native-billing.js` deduplicates receipts within a batch and shares matching
in-flight verification across Restore and purchase callbacks for the same
session. A controller-wide limit allows at most three receipt requests at a
time. Every receipt settles before the complete Restore resolves or rejects,
so an early failure neither skips later receipts nor releases the purchase
reservation while verification is still running.

`native-membership.js` can make a protected server read after receipt progress.
A successful, current read may finish the Premium entry check while unrelated
receipt verification continues. Progress is coalesced into one in-flight read
plus a required later read when another event supersedes it. An older allowed
response cannot skip a denial after the latest event. Full Restore failure
still permits a final protected read; the failed receipt itself is not treated
as membership evidence.

`native-runtime.js` connects this recovery to the existing receipt/session
events and removes listeners when it finishes or the page leaves.
`native-session.js` exposes a read-only, memory-only identity scope to reject
late responses after logout, account replacement or lifecycle reload. Only
the private, successful authenticated refresh path can preserve that scope,
after the existing durable compare-and-swap checks. Public session saves
cannot request that exception. Stored credentials and the existing epoch/CAS
rules are unchanged.

`native-member-state.js` invalidates a read that began before the first purchase
event, then drains later progress without repeatedly aborting the current
purchase check. It must obtain a response to a read begun after the final
event. A completed run stops accepting progress before publishing its result,
so an event during publication or in the following microtask starts a new
read. Account changes, logout and hidden/left pages still invalidate
immediately. `native-login.js` uses the shared reader when present and retains
the legacy fallback otherwise; the manual Restore button is re-enabled on
completion or failure.

## Authority and limits

Only existing protected server responses establish membership. Receipt
callbacks, a successful Restore, a local status and the identity scope grant
no access. This patch changes no backend admission switches, entitlement
freshness limits, refund/revocation rules, products, periods or release flags.
It does not replay protected writes or cache completed verification results.
The existing native automatic-Restore schedule is unchanged. The Java plugin
still queries subscription and one-time purchases sequentially.

The complete manual Restore still waits for its batch to settle, including
failures, before releasing its purchase reservation. Slow Play/provider or
network calls can therefore still take time. Device timing, cold-start and
foreground behavior should be checked in the next authorized build; local
promise tests do not establish real-world latency. No build, signing,
publication or backend operation was performed for this patch.

## Local verification

The new recovery suite is included in `tests/test_mobile_scaffold.py`, so the
existing scaffold CI contract runs it automatically. Verification used
synthetic sessions/receipts and controlled responses, without purchases or
external requests.

```sh
node --test tests/native_billing_runtime_test.cjs tests/native_membership_recovery_test.cjs tests/native_plans_runtime_test.cjs tests/native_login_runtime_test.cjs tests/native_public_data_test.cjs tests/native_session_runtime_test.cjs tests/member_session_persistence_test.cjs tests/native_member_state_test.cjs tests/premium_game_session_refresh_test.cjs tests/member_login_session_refresh_test.cjs
python3 -m unittest discover -s tests -p test_mobile_scaffold.py -v
git diff --check
```

The Node runner passed all 93 reported tests; its legacy contract scripts also
reported 52 billing cases, 13 login cases and 14 public-data cases. The scaffold
suite passed all four tests, including packaged scripts and runtime contracts.
Regression coverage includes bounded concurrency, batch deduplication,
all-settled failure, latest-event denial, normal token rotation, account
replacement, durable-storage conflicts, late refresh after logout, listener
cleanup, timeout, progress bursts and both synchronous/microtask completion
races. No real device timing result is recorded here.
