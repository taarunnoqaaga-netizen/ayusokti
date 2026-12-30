# Ayusokti system architecture (recovered inventory)

## Connected services
- Website: https://www.ayusokti.com
- Vercel project: luxiva-website (prj_WDUfXwb10w2QTg6zjsqxG8F2hsOP)
- Supabase project: luxiva-website (tguzbulfnppqfwrqxgpg), region ap-southeast-1
- GitHub repository: https://github.com/taarunnoqaaga-netizen/ayusokti

## Supabase Edge Functions recovered
- admin-api — active version 43; implements action-level authorization and customer login/order, admin permissions, content, orders, CRM, courier, partner and verification actions.
- steadfast-webhook — active version 2; authenticates webhook signatures/bearer tokens, deduplicates events, maps courier states to order states and records order events.

Both function sources are copied from the live Supabase project into this repository. Environment-variable names are referenced in source; secret values are not exported.

## Database
See docs/database-schema.json and docs/database-inventory.md. All public tables returned by the schema inventory have RLS enabled.

## Vercel serverless route inventory
The working deployment manifest lists src/api/home.js, src/api/product-verify.js, src/api/verify.js, src/api/verify-link.js, src/api/verify-link-check.js and src/vercel.json. Their complete source still needs export without truncation before this repository can be considered a deployable mirror.

## Deployment safety
The working production alias was restored to the earlier verified deployment. The latest Vercel project deployment metadata does not currently represent that working production alias. This recovery branch is backup/inventory only; do not connect it to automatic production deployment yet.
