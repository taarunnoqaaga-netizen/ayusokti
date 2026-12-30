# Ayusokti — recovered website and backend

This branch is a structured recovery snapshot for the Ayusokti website and connected backend. It is intentionally separate from `main` and is **not configured as a production deployment source**.

## Recovered and committed

### Website and Vercel routes
- Compressed homepage + public verification page snapshots: `archive/static-page-snapshots.tar.gz`.
- Compressed current homepage and original upstream HTML snapshots: `archive/current-production.html.gz` and `archive/upstream-home.html.gz`.
- Live verification page responses: `archive/live-api-snapshots/`.
- Public content and branding settings: `supabase/store-settings.public.json` (22 settings).
- Vercel routing/redirect configuration: `src/vercel.json`.
- All five API handlers are now present in `src/api/`. `verify-link-check.js` is the exact recovered source. The other four are documented reconstructions; `home.js` now serves the archived production homepage without calling the old upstream deployment. See `docs/vercel-api-inventory.md`.
- Legacy Admin dashboard snapshot and standalone recovery route are in `archive/admin-dashboard-current.html.gz` and `admin-recovery/`.
- Repeatable offline route smoke tests: `node tests/route-smoke.mjs`.

### Supabase backend and database
- Supabase Edge Function `admin-api` (active version 43), complete source and Deno import map.
- Supabase Edge Function `steadfast-webhook` (active version 2), complete source and Deno import map.
- All 17 migrations recovered from `supabase_migrations.schema_migrations` into `supabase/migrations/`.
- The one-time admin bootstrap token hash in migration `20261124212953` was deliberately replaced with `REDACTED_BOOTSTRAP_TOKEN_HASH`; never restore or reuse an old bootstrap token hash.
- Public database schema snapshot for 17 tables: `docs/database-schema.json`.
- Generated TypeScript database types: `supabase/database.types.ts`.
- RLS policy snapshot: `docs/rls-policies.json` and `docs/rls-policies.md`.
- Public product catalog snapshot: `docs/products.public.json`; aggregate-only table row counts: `docs/table-row-counts.json`.
- Migration and security inventories: `docs/migrations-inventory.json`, `docs/security-advisories.md`.

### Media and recovery notes
- Supabase Storage inventory: `supabase/storage.inventory.json`. At capture time, `site-assets` held 31 public image/video objects (42,955,505 bytes). SHA-256 checksums for all 31 downloaded assets are in `docs/storage-assets.sha256`. The private `support-chat` bucket had no objects at capture time.
- Download and hash-verify public media: `python3 scripts/download-public-assets.py`. Files are saved under `restored-assets/`; the originals remain in Supabase Storage and the binary media is not duplicated in Git.
- Extract archived pages locally: `sh scripts/restore-static-pages.sh`.
- Website requirements, system architecture, Vercel route/project inventory, validation results, recovery instructions and environment variable names are in `docs/`.

## Still incomplete — do not deploy this branch yet
- Four Vercel route files are reconstructed from clipped source excerpts and verified live output, rather than recovered byte-for-byte. The self-contained homepage handler serves the exact production snapshot and all route smoke tests pass. A Vercel Preview build remains untested because the team reached its daily deployment API limit.
- The complete original front-end authoring source/build configuration was not available; the rendered homepage snapshot is preserved in compressed form.
- The 31 media binaries remain in Supabase Storage; the committed downloader restores and SHA-256-verifies them while the original bucket remains available.
- Exact Vercel build/root settings and the full set of deployment secrets still need to be reconciled. Secret values are intentionally not stored in Git.

## Security
Never commit customer orders, customer profiles, private chat attachments, passwords, service-role keys, Steadfast API credentials, webhook tokens, or decrypted environment values. This repository contains source, schema/metadata, and public website content snapshots only.

## Production safety
The production website was restored to a previously verified working Vercel deployment. Do not point production to this recovery branch until the original app build configuration is confirmed and a full Preview test passes for orders, customer login, admin login, chat, courier webhooks and product verification.
