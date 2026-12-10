-- REVIEW / disposable PostgreSQL only. Not a Supabase migration.
-- Server-owned positive evidence + permanent exact-order refund fences.
-- Never grants access, calls stores, acknowledges payments or enables billing.
begin;
create schema native_evidence_stage;
revoke all on schema native_evidence_stage from public;

create table native_evidence_stage.chains (
 provider text not null check(provider in ('google_play','apple_storekit')),
 chain_id text not null,
 owner_id uuid not null,
 purchase_kind text not null check(purchase_kind in ('subscription','one_time')),
 primary key(provider,chain_id),
 unique(provider,chain_id,owner_id,purchase_kind),
 check((provider='google_play' and chain_id ~ '^[a-f0-9]{64}$') or
       (provider='apple_storekit' and chain_id ~ '^[0-9]{1,30}$'))
);
create table native_evidence_stage.orders (
 provider text not null,
 order_id text not null,
 chain_id text not null,
 owner_id uuid not null,
 plan text not null check(plan in ('monthly','annual','three_day')),
 purchase_kind text generated always as (case when plan='three_day' then 'one_time' else 'subscription' end) stored,
 period_start timestamptz not null,
 period_end timestamptz not null,
 recorded_at timestamptz not null default statement_timestamp(),
 primary key(provider,order_id),
 foreign key(provider,chain_id,owner_id,purchase_kind)
   references native_evidence_stage.chains(provider,chain_id,owner_id,purchase_kind),
 check((provider='google_play' and order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$') or
       (provider='apple_storekit' and order_id ~ '^[0-9]{1,30}$')),
 check(isfinite(period_start) and isfinite(period_end) and period_start < period_end),
 check(plan <> 'three_day' or (period_end-period_start=interval '72 hours'
       and (provider <> 'apple_storekit' or order_id=chain_id)))
);
-- A non-renewing token may represent only one order.
create unique index one_order_per_pass_chain on native_evidence_stage.orders(provider,chain_id) where plan='three_day';
-- Can precede the first verified positive receipt. Intentionally no order FK.
-- A negative event never affects an unrelated renewal that shares a chain.
create table native_evidence_stage.refund_fences (
 provider text not null,
 order_id text not null,
 chain_id text not null,
 recorded_at timestamptz not null default statement_timestamp(),
 primary key(provider,order_id),
 check((provider='google_play' and order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
             and chain_id ~ '^[a-f0-9]{64}$') or
       (provider='apple_storekit' and order_id ~ '^[0-9]{1,30}$'
             and chain_id ~ '^[0-9]{1,30}$'))
);
alter table native_evidence_stage.chains enable row level security;
alter table native_evidence_stage.orders enable row level security;
alter table native_evidence_stage.refund_fences enable row level security;

-- Trusted worker ONLY, after independently verified store evidence.
-- Immutable order and chain binding; conflicting observations must be reviewed.
-- Google period_start is subscription start, not necessarily the renewal start.
create function native_evidence_stage.stage_order(
 p_provider text,p_order text,p_chain text,p_owner uuid,p_plan text,
 p_start timestamptz,p_end timestamptz
) returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare
 c native_evidence_stage.chains%rowtype;
 o native_evidence_stage.orders%rowtype;
 f native_evidence_stage.refund_fences%rowtype;
 inserted integer;
 kind text:=case when p_plan='three_day' then 'one_time' else 'subscription' end;
begin
 -- Same lock namespace/order as fence_order: serializes refund-first and
 -- positive-first arrivals within one transaction, not across network calls.
 perform pg_advisory_xact_lock(hashtextextended('vq-native-order:'||p_provider||':'||p_order,0));
 if p_start is null or p_end is null or p_start>statement_timestamp() or p_end<=statement_timestamp() then
   raise exception 'noncurrent evidence' using errcode='22023';
 end if;
 select * into f from native_evidence_stage.refund_fences
   where provider=p_provider and order_id=p_order;
 if found and f.chain_id is distinct from p_chain then
   raise exception 'refund binding mismatch' using errcode='23514';
 end if;
 insert into native_evidence_stage.chains(provider,chain_id,owner_id,purchase_kind)
   values(p_provider,p_chain,p_owner,kind) on conflict do nothing;
 select * into strict c from native_evidence_stage.chains
   where provider=p_provider and chain_id=p_chain;
 if c.owner_id is distinct from p_owner or c.purchase_kind is distinct from kind then
   raise exception 'chain owner or kind mismatch' using errcode='23514';
 end if;
 insert into native_evidence_stage.orders(provider,order_id,chain_id,owner_id,plan,period_start,period_end)
   values(p_provider,p_order,p_chain,p_owner,p_plan,p_start,p_end) on conflict(provider,order_id) do nothing;
 get diagnostics inserted = row_count;
 select * into strict o from native_evidence_stage.orders where provider=p_provider and order_id=p_order;
 if (o.chain_id,o.owner_id,o.plan,o.period_start,o.period_end)
    is distinct from (p_chain,p_owner,p_plan,p_start,p_end) then
   raise exception 'immutable order mismatch' using errcode='23514';
 end if;
 if exists(select 1 from native_evidence_stage.refund_fences where provider=p_provider and order_id=p_order) then
   return 'staged_suppressed';
 end if;
 return case when inserted=1 then 'staged_pending' else 'replayed_pending' end;
end $$;

-- Only call after authoritative exact-order refund confirmation (not raw RTDN
-- or ASSN messages). Conservative even for partial refunds. A reversal needs
-- separate reviewed recovery; this function never clears a fence.
create function native_evidence_stage.fence_order(p_provider text,p_order text,p_chain text)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare
 o native_evidence_stage.orders%rowtype;
 f native_evidence_stage.refund_fences%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('vq-native-order:'||p_provider||':'||p_order,0));
 select * into o from native_evidence_stage.orders where provider=p_provider and order_id=p_order;
 if found and o.chain_id is distinct from p_chain then
   raise exception 'order binding mismatch' using errcode='23514';
 end if;
 insert into native_evidence_stage.refund_fences(provider,order_id,chain_id)
   values(p_provider,p_order,p_chain) on conflict do nothing;
 select * into strict f from native_evidence_stage.refund_fences where provider=p_provider and order_id=p_order;
 if f.chain_id is distinct from p_chain then
   raise exception 'immutable refund mismatch' using errcode='23514';
 end if;
 return 'fenced';
end $$;

-- Durable authenticated notifications. Trusted ingress must independently
-- verify provider signatures, canonicalize the verified event (including the
-- original lookup token when needed), then encrypt it with server-held AEAD
-- keys BEFORE this call. Never put raw tokens, JWS or plaintext in this table.
-- A digest is of the canonical event, not randomized ciphertext. The DB
-- does not verify provider signatures or perform encryption.
create table native_evidence_stage.notification_inbox (
 provider text not null,
 source_scope text not null,
 notification_id text not null,
 event_at timestamptz not null,
 priority boolean not null,
 event_digest text not null check(event_digest ~ '^[a-f0-9]{64}
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;
),
 key_id text not null check(key_id ~ '^[A-Za-z0-9._-]{1,64}
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;
),
 nonce bytea not null check(octet_length(nonce)=12),
 ciphertext bytea not null check(octet_length(ciphertext) between 1 and 524288),
 auth_tag bytea not null check(octet_length(auth_tag)=16),
 state text not null default 'pending' check(state in ('pending','leased','reconciled','manual_review')),
 attempts bigint not null default 0 check(attempts>=0),
 available_at timestamptz not null default clock_timestamp(),
 lease_id uuid,
 lease_until timestamptz,
 received_at timestamptz not null default clock_timestamp(),
 primary key(provider,source_scope,notification_id),
 unique(key_id,nonce),
 check((provider='google_play' and source_scope ~ '^projects/[a-z0-9-]+/subscriptions/[A-Za-z0-9._~-]+
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;

             and notification_id ~ '^[0-9]{1,64}
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;
)
       or (provider='apple_storekit' and source_scope='Production'
             and notification_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;
)),
 check(length(source_scope)<=512 and isfinite(event_at)),
 check((state='leased' and lease_id is not null and lease_until is not null)
       or (state<>'leased' and lease_id is null and lease_until is null))
);
alter table native_evidence_stage.notification_inbox enable row level security;
create index inbox_ready on native_evidence_stage.notification_inbox(priority desc,available_at,received_at)
 where state in ('pending','leased');

create function native_evidence_stage.enqueue_notification(
 p_provider text,p_scope text,p_id text,p_event_at timestamptz,p_priority boolean,
 p_digest text,p_key text,p_nonce bytea,p_ciphertext bytea,p_tag bytea
) returns text language plpgsql security invoker set search_path=pg_catalog as $
declare n native_evidence_stage.notification_inbox%rowtype; inserted integer;
begin
 if p_event_at is null or not isfinite(p_event_at) or
    p_event_at>clock_timestamp()+interval '5 minutes' then
   raise exception 'invalid notification time' using errcode='22023';
 end if;
 -- Serializes deliveries of the same provider event, including different
 -- randomized encrypted envelopes. A replay never changes the original.
 perform pg_advisory_xact_lock(hashtextextended(
    'vq-native-inbox:'||p_provider||':'||p_scope||':'||p_id,0));
 select * into n from native_evidence_stage.notification_inbox
   where provider=p_provider and source_scope=p_scope and notification_id=p_id;
 if found then
   if (n.event_digest,n.event_at,n.priority) is distinct from (p_digest,p_event_at,p_priority) then
     raise exception 'notification identity conflict' using errcode='23514';
   end if;
   return 'already_persisted';
 end if;
 insert into native_evidence_stage.notification_inbox
   (provider,source_scope,notification_id,event_at,priority,event_digest,key_id,nonce,ciphertext,auth_tag)
   values(p_provider,p_scope,p_id,p_event_at,p_priority,p_digest,p_key,p_nonce,p_ciphertext,p_tag);
 get diagnostics inserted=row_count;
 if inserted<>1 then raise exception 'inbox write failed'; end if;
 return 'persisted';
end $;

-- Claim at most one job in a short DB transaction. Do provider API/network
-- work OUTSIDE the transaction. Only the active lease can complete the job.
create function native_evidence_stage.claim_notification()
returns setof native_evidence_stage.notification_inbox
language sql security invoker set search_path=pg_catalog as $
 with candidate as (
  select provider,source_scope,notification_id
  from native_evidence_stage.notification_inbox
  where (state='pending' and available_at<=clock_timestamp())
     or (state='leased' and lease_until<=clock_timestamp())
  order by priority desc,received_at,provider,source_scope,notification_id
  limit 1 for update skip locked
 )
 update native_evidence_stage.notification_inbox n
 set state='leased',attempts=n.attempts+1,lease_id=gen_random_uuid(),
     lease_until=clock_timestamp()+interval '5 minutes'
 from candidate c
 where (n.provider,n.source_scope,n.notification_id)=(c.provider,c.source_scope,c.notification_id)
 returning n.*;
$;

-- Call in the same transaction as the eventual authoritative reconciliation
-- writes. No HTTP ACK, payment, access grant, or refund reversal here.
-- Failure is retried after 60 seconds; unresolved ownership goes to manual
-- review, never silently discarded. A stale worker cannot mark completion.
create function native_evidence_stage.finish_notification(
 p_provider text,p_scope text,p_id text,p_lease uuid,p_outcome text
) returns boolean language plpgsql security invoker set search_path=pg_catalog as $
declare affected integer;
begin
 if p_outcome is null or p_outcome not in ('reconciled','retry','manual_review') then
   raise exception 'invalid notification outcome' using errcode='22023';
 end if;
 update native_evidence_stage.notification_inbox
 set state=case when p_outcome='retry' then 'pending' else p_outcome end,
     available_at=case when p_outcome='retry' then clock_timestamp()+interval '60 seconds' else available_at end,
     lease_id=null,lease_until=null
 where provider=p_provider and source_scope=p_scope and notification_id=p_id
   and state='leased' and lease_id=p_lease and lease_until>clock_timestamp();
 get diagnostics affected=row_count;
 return affected=1;
end $;

revoke all on all tables in schema native_evidence_stage from public;
revoke all on all functions in schema native_evidence_stage from public;
-- Also strip explicit default grants if the target database has configured them.
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on schema native_evidence_stage from %I',r);
     execute format('revoke all on all tables in schema native_evidence_stage from %I',r);
     execute format('revoke all on all functions in schema native_evidence_stage from %I',r);
   end if;
 end loop;
end $$;
commit;
