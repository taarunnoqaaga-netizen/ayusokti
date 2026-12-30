# Ayusokti — source recovery and system backup

This repository contains a structured recovery snapshot for the Ayusokti website and its connected backend. It is deliberately kept on the `recovery/source-inventory` branch and is **not configured as a production deployment source**.

## Recovered and committed
- Supabase public database schema snapshot for 17 tables (`docs/database-schema.json`). No customer/order/message rows were exported.
- Human-readable table inventory (`docs/database-inventory.md`).
- Supabase Edge Function source: `admin-api` (active version 43) and `steadfast-webhook` (active version 2), including their Deno import maps.
- Website requirements and feature brief (`docs/website-requirements.md`).
- System architecture and deployment-safety notes (`docs/architecture.md`).
- Product image clarity CSS patch (`patches/product-image-clarity.css`).

## Still to recover before calling this a complete source mirror
- Full public frontend HTML/source and its media assets.
- Full Vercel serverless API route sources (`src/api/*`) and `src/vercel.json`.
- Exact Vercel build/root settings and a names-only environment-variable inventory.
- Supabase Storage bucket/object inventory and any other non-database assets.

The currently working production website must remain untouched until those items are recovered, checked and tested in a Preview deployment.

## Security
Never commit real customer data, authentication credentials, Supabase service-role keys, Steadfast API keys/secrets, webhook tokens, or private environment-variable values. Keep only source code, schema metadata and documentation in Git.
