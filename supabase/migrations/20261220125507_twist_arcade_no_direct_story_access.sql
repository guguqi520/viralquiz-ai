-- The private story table is never directly readable. Only issue_v1 serves one entitled round.
create policy no_direct_story_access on twist_arcade.story_v1 as restrictive for all to public using (false) with check (false);
