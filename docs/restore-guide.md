# Ayusokti recovery guide

This guide restores the recoverable source snapshot and public media. It does not deploy anything.

## 1. Get the recovery branch

```sh
git clone https://github.com/taarunnoqaaga-netizen/ayusokti.git
cd ayusokti
git checkout recovery/source-inventory
```

## 2. Restore public Supabase media

Python 3 is required. The media bucket is public, so the script needs only the project URL and no service-role key.

```sh
python3 scripts/download-public-assets.py
```

Assets are saved under `restored-assets/site-assets/`. The script checks both recorded file sizes and SHA-256 hashes listed in `docs/storage-assets.sha256`.

## 3. Extract the archived website pages

```sh
sh scripts/restore-static-pages.sh
```

This extracts the homepage, public verification page and a sample verification-link template. The homepage is a rendered HTML snapshot, not the original authoring source. The legacy Admin HTML snapshot can be extracted with `gzip -dc archive/admin-dashboard-current.html.gz > admin-dashboard.html`.

## 4. Check the recovered API routes

```sh
node tests/route-smoke.mjs
```

This tests the self-contained homepage snapshot, the two verification pages, Bengali-digit phone normalization, and delegation to the recovered Supabase verification actions.

See `docs/vercel-api-inventory.md` for which route files are exact source and which have been reconstructed from production output.

## 5. Database/backend recovery

- Database structure and types: `docs/database-schema.json` and `supabase/database.types.ts`.
- Applied SQL migrations: `supabase/migrations/`.
- The initial admin bootstrap token hash was redacted. Generate a new one-time bootstrap token when initializing a new environment; do not reuse the old hash.
- Edge Function sources are under `supabase/functions/`. Configure runtime values in Supabase secrets, not in Git.
- Public site content is preserved in `supabase/store-settings.public.json`.
- The non-customer-facing product catalog and aggregate row counts are documented in `docs/products.public.json` and `docs/table-row-counts.json`. The stored product name is legacy Luxiva; this snapshot intentionally preserves the database value and does not change it.

## 6. Before any deployment

This recovery branch is not yet a validated deployable mirror. Confirm the original Vercel root/build settings, review the reconstructed API wrappers, configure all deployment secrets in Vercel/Supabase, run a Preview deployment, and verify order submission, customer/admin login, chat, courier webhooks and product verification before assigning any production domain.
