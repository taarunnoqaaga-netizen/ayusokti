# Vercel environment variable names

Inventory captured 2026-12-30 using metadata only; values are intentionally omitted.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase publishable key |

No decrypted environment values were requested or stored. Supabase Edge Function runtime also references `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ANON_KEY`; values remain in the Supabase function secret store and must never be committed.
