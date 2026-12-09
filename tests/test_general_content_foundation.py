"""Offline review of unexecuted ordinary Premium SQL. No DB connection."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "supabase/design/general-content-foundation-review.sql"


class GeneralContentFoundationReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = SOURCE.read_text(encoding="utf-8").lower()

    def test_safe_private_namespace_and_no_adult_content(self):
        s = self.sql
        self.assertIn("design-only. do not apply automatically", s)
        self.assertIn("create schema if not exists general_content", s)
        self.assertIn("general_content.questions", s)
        self.assertIn("audience = 'general'", s)
        self.assertNotIn("premium_private.", s.replace(
            "-- never reuse premium_private adult/age/membership tables.", ""
        ).replace(
            "-- it must not query premium_private or introduce an adult access path.", ""
        ))

    def test_all_browser_privileges_denied_and_rls_enabled(self):
        s = self.sql
        self.assertIn("enable row level security", s)
        self.assertIn("revoke all on all tables in schema general_content", s)
        self.assertIn("from public, anon, authenticated, service_role", s)
        self.assertNotIn("grant select", s)
        self.assertNotIn("create policy", s)
        self.assertNotIn("security definer", s)

    def test_install_fails_if_schema_or_tables_already_exist(self):
        s = self.sql
        self.assertIn("create schema general_content;", s)
        self.assertIn("create table general_content.questions", s)
        self.assertIn("create table general_content.release_control", s)
        self.assertNotIn("if not exists", s)
        self.assertNotIn("on conflict", s)
        self.assertIn("begin;", s)
        self.assertIn("commit;", s)

    def test_strict_rls_and_existing_roles_never_exposed(self):
        s = self.sql
        self.assertIn("alter table general_content.questions force row level security", s)
        self.assertIn("alter table general_content.release_control force row level security", s)
        self.assertIn("revoke all on schema general_content from public, anon, authenticated, service_role", s)
        self.assertNotIn("grant usage", s)
        self.assertNotIn("grant execute", s)

    def test_no_unreviewed_question_can_publish(self):
        s = self.sql
        self.assertIn("is_published boolean not null default false", s)
        self.assertIn("editorial_status = 'approved'", s)
        self.assertIn("reviewed_at is not null", s)
        self.assertIn("published_at is not null", s)
        self.assertIn("check (enabled = false)", s)
        self.assertIn("enabled boolean not null default false", s)
        self.assertIn("jsonb_array_length(options_en) = 4", s)
        self.assertIn("jsonb_array_length(options_zh) = 4", s)

if __name__ == "__main__":
    unittest.main()
