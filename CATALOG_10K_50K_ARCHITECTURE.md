# ViralQuiz 10K Free / 50K General Premium — scalable catalog contract

Status: **architecture target only**, not published inventory, source rights, approved content, or permission to activate billing. Created 2026-12-09.

## Product outcomes

- **Free target:** 10,000 original, reviewed, general-audience questions. Play without login; shorter 5/10/20-question rounds, locally remembered seen questions, shareable results, optional feedback. Daily generated candidates do not count toward the target until published.
- **General Premium target:** 50,000 separately reviewed, **non-adult** questions. More original categories: combinatorics, multi-step deduction, visual/spatial reasoning, advanced trivia, logic grid puzzles, language puzzles, memory, timed competitive challenges, and explained multi-round quests.
- Adult or legacy `premium_private` content **never** contributes to either count. Never reuse adult payment products or entitlements.
- **Do not copy** third-party copyrighted question text, licensed illustrations, or paid bank exports. Research popularity and gameplay mechanics, create original questions, maintain source/license metadata.

## 1. Data model and lifecycle

Every curated question has a stable, non-recycled ID, audience (free/general_premium), category, subcategory, question language pair, structured render type (text/visual/interactive), difficulty, explanation, version, reviewed_at, published_at, original/licensed source provenance and status.

Allowed states:
`draft -> editorial_review -> approved -> published -> retired`, with explicit `rejected` and `quarantined` branches. No implicit publishing through generation success, checkout redirect, or a browser switch. Content edits create a new version and re-enter review; historical attempts keep the original version identifier. Only validated published versions are eligible for gameplay. Quarantined/retired questions cannot be included in new rounds.

Separate source/provenance, author rights, translation correctness, objective answer proof, and fact-check notes from public payloads. Do not expose private explanations or all correct answers ahead of answering.

## 2. Storage architecture

**Free:** a signed/reproducible manifest for category/time-limited sharded public JSON (roughly 100–250 questions per shard), independent digest and immutable version. Cache only current relevant shards, paginate or fetch more when the player continues. Do not ship a 10,000-question JS blob to every visitor. Validate each published shard and manifest before deployment. Keep a small offline fallback of already public material.

**Premium:** private `general_content` Supabase schema with FORCE RLS, default denied. Current verified baseline has **zero** ordinary Premium questions and release off. Do not install an extra schema, import drafts, grant privileges, expose `service_role` to browser or deploy an answer-returning endpoint without separately reviewed and authorized migration. Future trusted server endpoints must check verified Supabase identity, Stripe/customer linkage, effective entitlement, revocation/suppression, and release flag on **every** paged request. Give players only the question/options until their answer is graded; server must grade protected answers.

With 50k Premium questions expect pagination, category/difficulty indexes, immutable versions, per-user reviewed progress, incremental backups and query-budget benchmarks; volume does not imply automatically playable content.

## 3. Personalized discovery without per-player AI API spend

Daily new pool: aim for **up to 50** original candidates, but accept fewer when quality checks fail. Editor approves; do not claim they're fresh until published. Every visitor gets a seeded, stable daily set from *approved* free questions. Use pseudonymous local-only ID initially and optionally authenticated progress with consent; no hidden geolocation or personal profiling. Track seen question IDs/version, diversity by type, and avoid consecutive repeats. New visitors can play immediately.

Create separate weekly theme slots: Brain Teasers, Logical Detective, Visual Patterns, Wordplay, Weird-but-True Trivia, Lateral Puzzles, Luck-for-fun; children's/all-ages policy. Mix difficulty and unlock harder categories as voluntary preferences, not compulsory spend.

## 4. Quality scoring and retirement

Only use **privacy-conscious aggregated** measurements after sufficient legitimate rounds: question exposure, answer distribution, completion/skip/timeout rates, user-reported ambiguity, opt-in fun feedback, share/replay rate, reports of incorrect translation or answers. Avoid raw individual answers in public analytics, sensitive data, artificial ratings or fabricated popularity.

Define *review candidates*, not auto-retirement decisions: e.g. ≥100 distinct recorded plays with very high skips (>60%), many reports, near-duplicate stem, empirically invalid answers, low fun ratings from enough votes. Missing data is never a reason to auto-retire. A factual error triggers temporary quarantine and editor review; voluntary low ratings trigger queue for manual revision. Retire by changing active catalog entry without deleting historical IDs or grades; rollback to last approved version when necessary. Audit every state transition, actor, evidence, revision and published manifest SHA.

## 5. Premium sales page contract

Three proposed AUD tiers: A$2.99 one-time 3-day (no automatic renewal), A$9.99 monthly, A$79.99 annual. Plan selection and comparison can operate without payment. Real checkout button must remain disabled until approved separate Live payment deployment; do not represent a sample preview as actual merchant offer or a verified Stripe quote. On activation the server enforces plan-specific Price IDs and authenticated user/customer ownership, duplicate prevention, fixed idempotency, refunds, disputes, renewal and all entitlement revocations; 18+ excluded from all these plans. Distinct trial-credit offer requires separate approval.

## 6. Delivery milestones and acceptance

1. Build public payment comparison and plan chooser **without actual charge**, accurate fees/renewal/discount math, clean mobile UX and tests.
2. Implement offline validated manifest contract and one public *sample* sharded pack, disconnected from Premium.
3. Ingest and review 100 real all-ages candidate questions in a staging catalog without changing public authorization.
4. Only after content & permissions audit, integrate separate ordinary premium server grading, private pagination, read/revoke tests and TEST billing.
5. Independently approve real price objects, refunds, privacy/tax/compliance, webhook/suppression, monitoring, and then enable Live *only by a new explicit user authorization*.
6. Gradually scale published Free to 10k and private Premium to 50k with measured quality, not just nominal generation volume.

**Current reality:** Existing free catalog is hundreds of entries with known near-template material; 85 curated original puzzles + 15 interactive visual rounds + 24 fortune/door situations are separate content formats. Private `general_content` base table is empty. As of the last checked repo state, daily **new AI publication** remains dated December 7, 2026; newly generated 50/day drafts are not live daily publications. No consumer Live plan is enabled.
