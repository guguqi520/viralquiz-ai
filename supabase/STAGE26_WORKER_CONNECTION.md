# Stage 26 — Real restricted-worker runtime verification (no billing)

**Do not run the Stage 25 `SET LOCAL ROLE` SQL again.** Supabase SQL
Editor uses a managed `postgres` session without `SET` permission on the
custom role. That failure is expected. We need a genuine custom-role login.

## Current verified baseline

- Owner confirmed Stage 23 restricted role migration and Stage 24 permission
  audit passed.
- Stage 25's old role-simulation test failed *before the denial suite*.
- Role `vq_stripe_test_worker` is still `NOLOGIN`; no role-specific password
  has yet been provisioned.
- Both Stripe customer creation and Checkout payment flags remain OFF;
  this stage has NO customer writes, charges or entitlements.

## Provision safely (administrator + local psql)

This is a controlled manual action. Do not paste a database password into
the SQL Editor, into a shell command or argument, into GitHub, or into chat.
Use a trusted Mac Terminal with `psql` installed. If it is not installed,
pause rather than improvising a dashboard password query.

1. Connect **interactively** as the existing project database administrator
   using the *verified* Sydney Session pooler host and port 5432. The
   PostgreSQL client `-W` prompts for the admin password without placing it
   in shell history:

   ```sh
   psql -h aws-0-ap-southeast-2.pooler.supabase.com -p 5432 -d postgres \
     -U postgres.trfnodkchvztuomvvtkm -W "sslmode=require"
   ```

   If this psql invocation is not accepted by your client, use an equivalent
   connection with `PGSSLMODE=require` set in the environment, and do not
   put the password into a URI or command line.

2. At the `psql` prompt, first check the connected role:

   ```sql
   select current_user, session_user;
   ```

   Both should be `postgres`. If not, stop.

3. The **local psql meta-command** `\password` prompts twice and avoids
   typing the plaintext password into the SQL Editor/history:

   ```text
   \password vq_stripe_test_worker
   ```

   Use a password manager to generate a unique strong random password.
   Do not use the Supabase admin role password. After that succeeds, enable
   login for the restricted role:

   ```sql
   ALTER ROLE vq_stripe_test_worker LOGIN;
   ```

   This action changes ONLY the worker role's login status. Do not grant
   table privileges, membership in `postgres`, `bypassrls`, or extra
   function permissions.

4. Exit the admin session with `\q`. Reconnect **as the worker** via
   the same verified pooler host, port 5432, and role-prefixed username:

   ```sh
   psql -h aws-0-ap-southeast-2.pooler.supabase.com -p 5432 -d postgres \
     -U vq_stripe_test_worker.trfnodkchvztuomvvtkm -W "sslmode=require"
   ```

   `current_user` and `session_user` should now both be
   `vq_stripe_test_worker`. Do not manually `SET ROLE`.

5. Download the **current** source
   `supabase/tests/20261207_stripe_worker_actual_login_denials.sql`
   to your own machine, then run it in this worker psql session using
   `\i /path/to/20261207_stripe_worker_actual_login_denials.sql`.
   The script is psql-only, uses `ON_ERROR_STOP`, confirms session
   identity and the read-only readiness routine, then verifies 13
   prohibited actions are rejected with `42501`. It ends with ROLLBACK.

   Expected result:
   `PASS: worker connected, 13 denied operations, changes rolled back`.

6. If *any* permission test fails or the login is rejected, STOP. Do not
   grant new privileges or retry passwords repeatedly (the pooler may rate
   limit attempts). Keep Stripe test customer binding and Checkout flags OFF.

## After the isolated test

A successful psql test proves only the worker can connect and is denied the
tested direct operations. It is not enough to enable Stripe test Customer
creation. Next, review the allowed SECURITY DEFINER operations, resolve the
orphaned-Stripe-customer case and webhook lifecycle, and only then add a
role-specific `STRIPE_SHADOW_DB_URL` to Supabase Edge Function Secrets.
Never use the administrator URI for that setting.

Sources:
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/database/postgres/roles
