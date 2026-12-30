# Supabase database inventory

Snapshot captured 2026-12-30 from the connected Supabase project. Schema only; customer/order/message rows and secrets are intentionally excluded.

| Table | RLS | Columns | Purpose |
|---|---:|---:|---|
| `public.orders` | enabled | 39 | Orders, payment, courier, delivery GPS and referral fields |
| `public.clients` | enabled | 14 | Phone-keyed customer CRM summary |
| `public.order_events` | enabled | 7 | Order status/event history |
| `public.staff_profiles` | enabled | 10 | Admin/sub-admin roles and permissions |
| `public.audit_logs` | enabled | 8 | Admin activity audit trail |
| `public.admin_bootstrap_tokens` | enabled | 4 | One-time admin initialization token hashes |
| `public.products` | enabled | 9 | Product catalogue and pricing |
| `public.store_settings` | enabled | 3 | Website branding, content and store settings |
| `public.customer_profiles` | enabled | 9 | Phone-login customer profile and saved address/location |
| `public.steadfast_webhook_events` | enabled | 7 | Courier webhook event log and idempotency |
| `public.support_conversations` | enabled | 8 | Customer support conversation threads |
| `public.support_messages` | enabled | 12 | Customer/admin chat messages and attachments |
| `public.partners` | enabled | 11 | Partner identity, approval and commission activation |
| `public.partner_commissions` | enabled | 9 | Commission ledger linked to delivered orders |
| `public.partner_withdrawals` | enabled | 11 | Partner payout requests and processing |
| `public.partner_messages` | enabled | 8 | Partner/admin message threads |
| `public.verified_products` | enabled | 10 | Phone-based product authenticity verification |

## Notes
- All 17 listed public tables have Row Level Security enabled.
- Row counts are not exported; this is a structural inventory, not a customer-data backup.
- Orders include Steadfast identifiers/status, COD/payment status, referral and partner commission fields.
- Site settings are stored as JSON values in store_settings.


## Captured table row counts

Aggregate counts captured on 2026-12-30 are in `table-row-counts.json`. Only counts are recorded; no order, client, customer-profile, support-message, partner-message or audit-log contents were exported.

## Public product catalog

The current `products` table had one active catalog entry at capture time. Its stored name is `Luxiva Herbal Wellness` and price is `1500.00`; this legacy name differs from the current Ayusokti branding. See `products.public.json`. The database was not modified as part of this backup.
