# Ayusokti — recovered website and backend

This branch is a structured recovery snapshot for the Ayusokti website and connected backend. It is intentionally separate from `main` and is **not configured as a production deployment source**.

## Recovered and committed

### Website
- Compressed homepage + public verification page snapshots: `archive/static-page-snapshots.tar.gz` (homepage `index.html`, `verify-page.html`, and sample `verify-link-template.html`).
- Additional compressed homepage snapshot: `archive/current-production.html.gz`.
- Public content and branding settings: `supabase/store-settings.public.json` (22 settings).
- Vercel routing/redirect configuration: `src/vercel.json`.
- Exact Vercel verification-link check API source: `src/api/verify-link-check.js`.

### Supabase backend and database
- Supabase Edge Function `admin-api` (active version 43), complete source and Deno import map.
- Supabase Edge Function `steadfast-webhook` (active version 2), complete source and Deno import map.
- All 17 migrations recovered from `supabase_migrations.schema_migrations` into `supabase/migrations/`.
- The one-time admin bootstrap token hash in migration `20261124212953` was deliberately replaced with `REDACTED_BOOTSTRAP_TOKEN_HASH`; never restore or reuse an old bootstrap token hash.
- Public database schema snapshot for 17 tables: `docs/database-schema.json`.
- Generated TypeScript database types: `supabase/database.types.ts`.
- RLS policy snapshot: `docs/rls-policies.json` and `docs/rls-policies.md`.
- Migration and security inventories: `docs/migrations-inventory.json`, `docs/security-advisories.md`.

### Media and recovery notes
- Supabase Storage inventory: `supabase/storage.inventory.json`. At capture time, `site-assets` held 31 public image/video objects (42,955,505 bytes). SHA-256 checksums for all 31 downloaded assets are in `docs/storage-assets.sha256`. The private `support-chat` bucket had no objects returned in the inventory query.
- Download public media locally: `python3 scripts/download-public-assets.py`. Files are saved under `restored-assets/`; they remain hosted in the original Supabase bucket and are not duplicated in Git.
- Extract archived pages locally: `sh scripts/restore-static-pages.sh`.
- Website requirements, system architecture, Vercel route inventory and environment variable names are in `docs/`.

## Still incomplete — do not deploy this branch yet
- Exact source for `src/api/home.js`, `src/api/product-verify.js`, `src/api/verify.js` and `src/api/verify-link.js` could not be fully exported because the deployment file-content response was truncated. Their current rendered page behavior is preserved in the page snapshots; `public.product.verify` is implemented inside the recovered Supabase `admin-api` function.
- The 31 media binaries remain in Supabase Storage. The download script can restore public assets while the original bucket remains available.
- Exact Vercel build/root settings and the complete set of deployment secrets still need to be reconciled. Secret values are intentionally not stored in Git.

## Security
Never commit customer orders, customer profiles, private chat attachments, passwords, service-role keys, Steadfast API credentials, webhook tokens, or decrypted environment values. This repository currently contains source/schema/metadata and public website content only.

## Production safety
The production website was restored to a previously verified working Vercel deployment. Keep it untouched until the remaining API route source is recovered or intentionally rewritten, the public media is restored/verified, and a full Preview test passes.
