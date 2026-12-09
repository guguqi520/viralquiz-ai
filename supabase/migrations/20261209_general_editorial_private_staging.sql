-- Isolated ordinary Premium editorial staging. Does not imply review approval.
begin;
create table if not exists general_content.editorial_candidates (
  batch_id text not null check (batch_id ~ '^premium_[a-z0-9_]{8,80}$'),
  ordinal smallint not null check (ordinal between 1 and 1000),
  question_data jsonb not null check (jsonb_typeof(question_data) = 'object'),
  review_state text not null default 'pending_review'
    check (review_state = 'pending_review'),
  audience text not null default 'general' check (audience = 'general'),
  source_note text not null check (length(source_note) between 10 and 160),
  staged_at timestamptz not null default now(),
  primary key (batch_id,ordinal)
);
alter table general_content.editorial_candidates enable row level security;
revoke all on general_content.editorial_candidates from public,anon,authenticated;
do $$begin
 if (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from general_billing.release_control where singleton) is distinct from false
 then raise exception 'Cannot stage unpublished questions when public gates enabled'; end if;
end$$;
commit;
