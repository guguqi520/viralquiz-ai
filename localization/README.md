# Additional language resources

`source-ui.json` records the English and Simplified Chinese copy used for the new
locale translations. `translations/<locale>.json` binds each translated namespace
to that source digest. A null entry is unfinished; it is never replaced with
English to satisfy a completeness check. `pending/` contains the initial work
templates and is not served by the public build.

Run `node tools/build_new_locale_catalogs.cjs` after reviewing a translation.
Only a complete source-bound UI catalog enters `i18n-new-locales.js` and the
language selector. `localization/ui-readiness.json` supplies the same language
list to native preparation. Existing catalogs can still register their own
explicit translations; supplied values take precedence over these extensions.

`source-content.json` contains existing public question templates, facts, word
examples and teaching lessons. `translations/content-<locale>.json` translates
those sources. `node tools/build_new_locale_content.cjs` includes only complete
free-question or public-lesson sections in `localized-content-new-locales.js`.
These are translated versions of existing concepts, including the existing
numeric practice variations. They are not newly authored private questions.

Public question IDs stay unchanged. `canonicalSourceId` identifies the same
source/template instance across languages, so consumers can avoid cross-language
repeats. The public library still distinguishes IDs used for display and reports
from the source identity used for deduplication.

## Coverage is separate from interface readiness

Traditional Chinese (`zh-TW`), Indonesian (`id`) and Korean (`ko`) each have a
complete UI catalog with 1,389 translated keys across 22 namespaces. Together
with the original seven locales, they form the ten-language selector. Each new
locale also has 158 public question rows and all 19 public teaching lessons.
The public question rows include the existing numeric practice variations;
their count is not a count of newly authored concepts. Translation completeness
and automated solution checks do not replace an independent linguistic review.

None of the three new languages has an approved private member bank or member
course pool in this change. The explicit `memberLocales` capability remains the
original seven locales. The new-language member and training pages show a
localized unavailable notice and do not request a bank in another language.
Public lessons remain available. A future private-content release must update
the backend capability, approved translations and this UI capability together;
adding a locale to the selector does not grant membership or make a pool ready.

Feedback and deletion metadata require the matching server locale-allowlist
release. This branch never relabels a report or deletion request as English and
does not change deployed database constraints, payment switches or providers.

## Verification

The locale tests exercise real modules with synthetic browser/service fixtures:
selection and persistence, Chinese script aliases, complete keys and variables,
question solutions, public lessons, unavailable member routes, and first-load
asset order. Native preparation includes both resources; iOS overrides retain
their existing tab-session privacy copy. No tests send feedback, redeem codes,
start payments, call an AI provider or modify production data. Browser layout
and a complete release integration remain separate acceptance steps.
