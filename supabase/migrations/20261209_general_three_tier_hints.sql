-- Ordinary Premium all-ages private question columns for three graduated hints.
-- Existing table is empty, not released, RLS locked. This migration does NOT
-- publish, authorize human review, or grant any paid membership.
begin;
do $$ begin
 if (select count(*) from general_content.questions) <> 0 then
  raise exception 'Expected empty private ordinary Premium question table';
 end if;
 if (select enabled from general_content.release_control where singleton) is distinct from false
  or (select enabled from general_billing.release_control where singleton) is distinct from false then
  raise exception 'Must not alter private content after public release';
 end if;
end$$;
alter table general_content.questions
 add column hints_en jsonb not null,
 add column hints_zh jsonb not null,
 add column source_urls jsonb not null;
alter table general_content.questions
 add constraint general_three_hints_en check (
  case when jsonb_typeof(hints_en)='array' then
   jsonb_array_length(hints_en)=3
   and jsonb_typeof(hints_en->0)='string' and length(btrim(hints_en->>0))>=14
   and jsonb_typeof(hints_en->1)='string' and length(btrim(hints_en->>1))>=19
   and jsonb_typeof(hints_en->2)='string' and length(btrim(hints_en->>2))>=24
  else false end),
 add constraint general_three_hints_zh check (
  case when jsonb_typeof(hints_zh)='array' then
   jsonb_array_length(hints_zh)=3
   and jsonb_typeof(hints_zh->0)='string' and length(btrim(hints_zh->>0))>=6
   and jsonb_typeof(hints_zh->1)='string' and length(btrim(hints_zh->>1))>=9
   and jsonb_typeof(hints_zh->2)='string' and length(btrim(hints_zh->>2))>=12
  else false end),
 add constraint general_sources_required check (
  case when jsonb_typeof(source_urls)='array' then
   jsonb_array_length(source_urls) between 1 and 3
   and jsonb_typeof(source_urls->0)='string'
   and source_urls->>0 like 'https://%'
  else false end);
alter table general_content.questions enable row level security;
revoke all on general_content.questions from public,anon,authenticated;
commit;
