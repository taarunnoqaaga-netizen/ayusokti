# Ayusokti recovery guide

This guide is for restoring the recoverable website snapshot and public media from the recovery branch. It does not deploy anything.

## 1. Get the recovery branch

```sh
git clone https://github.com/taarunnoqaaga-netizen/ayusokti.git
cd ayusokti
git checkout recovery/source-inventory
```

## 2. Restore public Supabase media

Python 3 is required. The media bucket is public, so the script uses only the project URL and does not need a service-role key.

```sh
python3 scripts/download-public-assets.py
```

Assets are written to `restored-assets/site-assets/`. Their recorded SHA-256 values are in `docs/storage-assets.sha256`.

## 3. Extract the archived website pages

```sh
sh scripts/restore-static-pages.sh
```

This extracts the homepage, public verification page and a sample verification-link template. It is an output snapshot, not a replacement for the missing serverless source files.

## 4. Database/backend recovery

- Database structure and types: `docs/database-schema.json` and `supabase/database.types.ts`.
- Applied SQL migrations: `supabase/migrations/`.
- The initial admin bootstrap token hash was redacted from the recovered initial migration. Generate a new one-time bootstrap token when initializing a new environment; do not reuse the original hash.
- Edge Function sources are under `supabase/functions/`. Configure their required environment variables in Supabase secrets, not in Git.
- Public site content is preserved in `supabase/store-settings.public.json`.

## 5. Before any deployment

The Vercel routes `home.js`, `product-verify.js`, `verify.js` and `verify-link.js` are not yet fully recovered as source files. The currently rendered pages are archived, but this branch is not a complete deployable mirror. Recreate or recover those routes, configure all environment variables, run a Preview deployment and test order submission, customer login, admin login, chat, courier webhooks and product verification before assigning a production domain.
