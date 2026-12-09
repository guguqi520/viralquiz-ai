-- Store machine-only independent mathematics QA for private ordinary Premium.
-- This is NOT editorial approval, not publication and not a content grant.
begin;
create table if not exists general_content.independent_answer_checks (
  batch_id text not null,
  ordinal smallint not null,
  question_stem_sha256 text not null
    check (question_stem_sha256 ~ '^[a-f0-9]{64}$'),
  algorithm text not null check (length(algorithm) between 8 and 100),
  independent_answer_verified boolean not null
    check (independent_answer_verified = true),
  editorial_duplicate_warning boolean not null default false,
  human_approved boolean not null default false
    check (human_approved = false),
  publication_authorized boolean not null default false
    check (publication_authorized = false),
  verified_at timestamptz not null default now(),
  primary key (batch_id, ordinal),
  foreign key(batch_id,ordinal)
    references general_content.editorial_candidates(batch_id,ordinal)
    on delete restrict
);
alter table general_content.independent_answer_checks enable row level security;
revoke all on general_content.independent_answer_checks from public,anon,authenticated;
do $$ begin
 if (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from general_billing.release_control where singleton) is distinct from false
 then raise exception 'Independent QA cannot update during release'; end if;
end $$;
commit;
