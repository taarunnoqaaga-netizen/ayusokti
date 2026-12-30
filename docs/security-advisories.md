# Supabase advisory snapshot

Captured 2026-12-30 from Supabase project checks. This is a read-only findings snapshot; no settings or schema were changed.

## Findings requiring review
- **WARNING — Leaked Password Protection Disabled** (1 affected): Leaked password protection is currently disabled. https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- **INFO — RLS Enabled No Policy** (11 affected): Detects cases where row level security (RLS) has been enabled on a table but no RLS policies have been created. https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- **INFO — Unindexed foreign keys** (9 affected): Identifies foreign key constraints without a covering index, which can impact database performance. https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys
- **INFO — Unused Index** (14 affected): Detects if an index has never been used and may be a candidate for removal. https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index

## Interpretation
- The leaked-password protection check reports disabled; consider enabling it in Supabase Auth settings.
- The linter reports 11 public tables with RLS enabled but no policies. This can be intentional if all access is mediated by server-side service-role code, but verify each table is not exposed to anon/authenticated clients. Do not add blanket policies without reviewing the access model.
- Nine foreign-key indexes are missing according to the linter; review query patterns before adding indexes.
- Unused-index findings are advisory only and should not trigger automatic index deletion.
