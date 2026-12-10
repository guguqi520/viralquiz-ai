-- Disposable CI database only. No customer data or credentials.
begin;
do $$
declare
 u uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 v uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 h text:=repeat('a',64);
 h2 text:=repeat('b',64);
 hpass text:=repeat('c',64);
 t timestamptz:=statement_timestamp()-interval '1 hour';
 e timestamptz:=t+interval '72 hours';
begin
 -- Refund arrives before any receipt. It must persist and suppress replay.
 if native_evidence_stage.fence_order('google_play','GPA.12345-1',hpass)<>'fenced' then raise exception 'refund failed'; end if;
 if native_evidence_stage.stage_order('google_play','GPA.12345-1',hpass,u,'three_day',t,e)<>'staged_suppressed' then raise exception 'late receipt bypass'; end if;
 if native_evidence_stage.stage_order('google_play','GPA.12345-1',hpass,u,'three_day',t,e)<>'staged_suppressed' then raise exception 'replay bypass'; end if;
 -- A one-time purchase token cannot be reused or turned into a subscription.
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-6',hpass,u,'three_day',t,e);
  raise exception 'pass token reused';
 exception when unique_violation then null; end;
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-6',hpass,u,'monthly',t,e);
  raise exception 'pass token converted into subscription';
 exception when check_violation then null; end;
 -- An independent subscription order must not be suppressed.
 if native_evidence_stage.stage_order('google_play','GPA.12345-2',h,u,'monthly',t,e)<>'staged_pending' then raise exception 'unrelated order suppressed'; end if;
 if native_evidence_stage.stage_order('google_play','GPA.12345-2',h,u,'monthly',t,e)<>'replayed_pending' then raise exception 'duplicate order'; end if;
 -- Same chain, different owner (even on another order) is forbidden.
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-3',h,v,'monthly',t,e);
  raise exception 'cross-user chain accepted';
 exception when check_violation then null; end;
 -- Same order, another chain: rollback the tentative binding.
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-2',h2,v,'monthly',t,e);
  raise exception 'order reassigned';
 exception when check_violation then null; end;
 if exists(select 1 from native_evidence_stage.chains where chain_id=h2) then raise exception 'partial binding survived'; end if;
 -- No replay-based extension and no cross-provider product plan.
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-2',h,u,'monthly',t,e+interval '1 hour');
  raise exception 'order period overwritten';
 exception when check_violation then null; end;
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-4',h2,u,'three_day',t,e+interval '1 second');
  raise exception 'long pass accepted';
 exception when check_violation then null; end;
 begin
  perform native_evidence_stage.stage_order('google_play','GPA.12345-4',h,u,'monthly',t-interval '3 days',t);
  raise exception 'expired order accepted';
 exception when invalid_parameter_value then null; end;
 -- A conflicting refund must not fence an unrelated chain.
 begin
  perform native_evidence_stage.fence_order('google_play','GPA.12345-2',h2);
  raise exception 'wrong refund accepted';
 exception when check_violation then null; end;
 if exists(select 1 from native_evidence_stage.refund_fences where order_id='GPA.12345-2') then raise exception 'partial fence survived'; end if;
 -- Positive before refund; duplicate refund is idempotent.
 perform native_evidence_stage.fence_order('google_play','GPA.12345-2',h);
 perform native_evidence_stage.fence_order('google_play','GPA.12345-2',h);
 if native_evidence_stage.stage_order('google_play','GPA.12345-2',h,u,'monthly',t,e)<>'staged_suppressed' then raise exception 'refund replay bypass'; end if;
 -- A later renewal on the same subscription token remains distinct.
 if native_evidence_stage.stage_order('google_play','GPA.12345-7',h,u,'monthly',t,e+interval '30 days')<>'staged_pending' then raise exception 'new renewal suppressed'; end if;
 -- Apple uses numeric transaction + original transaction, not a Google token.
 if native_evidence_stage.stage_order('apple_storekit','12345','12345',v,'three_day',t,e)<>'staged_pending' then raise exception 'apple pass failed'; end if;
 begin
  perform native_evidence_stage.stage_order('apple_storekit','12346','12345',v,'three_day',t,e);
  raise exception 'apple pass reused chain';
 exception when check_violation then null; end;
 perform native_evidence_stage.fence_order('apple_storekit','12345','12345');
 if native_evidence_stage.stage_order('apple_storekit','12345','12345',v,'three_day',t,e)<>'staged_suppressed' then raise exception 'apple refund bypass'; end if;
 -- Stripe must never populate native evidence.
 begin
  perform native_evidence_stage.stage_order('stripe','GPA.12345-5',h,u,'monthly',t,e);
  raise exception 'stripe accepted';
 exception when check_violation then null; end;
 if (select count(*) from native_evidence_stage.orders)<>4 or
    (select count(*) from native_evidence_stage.refund_fences)<>3 or
    (select count(*) from native_evidence_stage.chains)<>3 then raise exception 'unexpected ledger counts'; end if;
end $$;

-- Queue tests use synthetic ciphertext only. No provider token or key.
do $$
declare
 scope text:='projects/vq-ci/subscriptions/native-test';
 t timestamptz:=statement_timestamp()-interval '1 day';
 h text:=repeat('a',64);
 b bytea:=decode(repeat('ab',32),'hex');
 tag bytea:=decode(repeat('cd',16),'hex');
 n native_evidence_stage.notification_inbox%rowtype;
 old_lease uuid;
begin
 if native_evidence_stage.enqueue_notification('google_play',scope,'1',t,false,h,'ci-key',
     decode(repeat('01',12),'hex'),b,tag)<>'persisted' then raise exception 'first intake failed'; end if;
 if native_evidence_stage.enqueue_notification('google_play',scope,'1',t,false,h,'ci-key',
     decode(repeat('02',12),'hex'),b,tag)<>'already_persisted' then raise exception 'duplicate intake failed'; end if;
 begin
  perform native_evidence_stage.enqueue_notification('google_play',scope,'1',t,false,repeat('b',64),'ci-key',
     decode(repeat('03',12),'hex'),b,tag);
  raise exception 'event identity reused';
 exception when check_violation then null; end;
 if native_evidence_stage.enqueue_notification('apple_storekit','Production',
     'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',t,true,h,'ci-key',
     decode(repeat('03',12),'hex'),b,tag)<>'persisted' then raise exception 'apple intake failed'; end if;
 begin
  perform native_evidence_stage.enqueue_notification('google_play',scope,'2',t,false,h,'ci-key',
     decode(repeat('03',12),'hex'),b,tag);
  raise exception 'AEAD nonce reused';
 exception when unique_violation then null; end;
 begin
  perform native_evidence_stage.enqueue_notification('apple_storekit','Sandbox',
     'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',t,false,h,'ci-key',
     decode(repeat('04',12),'hex'),b,tag);
  raise exception 'sandbox queued';
 exception when check_violation then null; end;
 begin
  perform native_evidence_stage.enqueue_notification('google_play',scope,'3',clock_timestamp()+interval '1 hour',false,h,'ci-key',
     decode(repeat('04',12),'hex'),b,tag);
  raise exception 'future event queued';
 exception when invalid_parameter_value then null; end;
 -- High priority first, one active lease at a time.
 select * into strict n from native_evidence_stage.claim_notification();
 if n.provider<>'apple_storekit' or n.attempts<>1 or n.state<>'leased' then raise exception 'priority claim failed'; end if;
 old_lease:=n.lease_id;
 -- Simulate a crashed worker and expired lease, without sleeping.
 update native_evidence_stage.notification_inbox set lease_until=clock_timestamp()-interval '1 second'
   where provider=n.provider and notification_id=n.notification_id;
 select * into strict n from native_evidence_stage.claim_notification();
 if n.provider<>'apple_storekit' or n.attempts<>2 or n.lease_id=old_lease then raise exception 'lease recovery failed'; end if;
 if native_evidence_stage.finish_notification(n.provider,n.source_scope,n.notification_id,old_lease,'reconciled') then
   raise exception 'stale worker completed';
 end if;
 if not native_evidence_stage.finish_notification(n.provider,n.source_scope,n.notification_id,n.lease_id,'retry') then
   raise exception 'retry failed';
 end if;
 select * into strict n from native_evidence_stage.claim_notification();
 if n.provider<>'google_play' or n.nonce<>decode(repeat('01',12),'hex') then raise exception 'replay modified data or backoff bypassed'; end if;
 if not native_evidence_stage.finish_notification(n.provider,n.source_scope,n.notification_id,n.lease_id,'manual_review') then
   raise exception 'manual review failed';
 end if;
 if exists(select 1 from native_evidence_stage.claim_notification()) then raise exception 'early retry or manual job claimed'; end if;
 update native_evidence_stage.notification_inbox set available_at=clock_timestamp()-interval '1 second'
   where provider='apple_storekit';
 select * into strict n from native_evidence_stage.claim_notification();
 if n.attempts<>3 or not native_evidence_stage.finish_notification(n.provider,n.source_scope,n.notification_id,n.lease_id,'reconciled') then
   raise exception 'reconciliation completion failed';
 end if;
 if exists(select 1 from native_evidence_stage.claim_notification()) then raise exception 'completed job claimed'; end if;
 if (select count(*) from native_evidence_stage.notification_inbox)<>2 then raise exception 'lost or duplicate event'; end if;
end $$;

do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_schema_privilege(r,'native_evidence_stage','USAGE') or
     has_table_privilege(r,'native_evidence_stage.orders','SELECT') or
     has_table_privilege(r,'native_evidence_stage.notification_inbox','SELECT') or
     has_function_privilege(r,'native_evidence_stage.claim_notification()','EXECUTE') or
     has_function_privilege(r,'native_evidence_stage.fence_order(text,text,text)','EXECUTE') then
     raise exception 'untrusted privileges: %',r;
  end if;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='native_evidence_stage' and c.relkind='r' and c.relrowsecurity)<>4 then
   raise exception 'missing RLS';
 end if;
end $$;
rollback;
do $$ begin
 if exists(select 1 from native_evidence_stage.orders) or
    exists(select 1 from native_evidence_stage.refund_fences) or
    exists(select 1 from native_evidence_stage.chains) or
    exists(select 1 from native_evidence_stage.notification_inbox) then raise exception 'fixture rollback failed'; end if;
end $$;
select 'Native immutable bindings, exact-order refund fences, notification leases, permissions and rollback passed' as result;
