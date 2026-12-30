# Row Level Security policy snapshot

Captured from `pg_policies` on 2026-12-30. This documents the existing public-schema policies only; it does not change permissions.

- **customer_profiles.Customers create own profile** — INSERT; roles: authenticated; USING: `—`; WITH CHECK: `(( SELECT auth.uid() AS uid) = id)`
- **customer_profiles.Customers read own profile** — SELECT; roles: authenticated; USING: `(( SELECT auth.uid() AS uid) = id)`; WITH CHECK: `—`
- **customer_profiles.Customers update own profile** — UPDATE; roles: authenticated; USING: `(( SELECT auth.uid() AS uid) = id)`; WITH CHECK: `(( SELECT auth.uid() AS uid) = id)`
- **orders.Customers view own orders** — SELECT; roles: authenticated; USING: `(( SELECT auth.uid() AS uid) = customer_id)`; WITH CHECK: `—`
- **orders.Public can submit orders** — INSERT; roles: anon,authenticated; USING: `—`; WITH CHECK: `((customer_id IS NULL) OR (customer_id = ( SELECT auth.uid() AS uid)))`
- **partner_commissions.partners read own commissions** — SELECT; roles: authenticated; USING: `(partner_id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `—`
- **partner_messages.partners read own messages** — SELECT; roles: authenticated; USING: `(partner_id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `—`
- **partner_withdrawals.partners create own withdrawals** — INSERT; roles: authenticated; USING: `—`; WITH CHECK: `(partner_id = ( SELECT auth.uid() AS uid))`
- **partner_withdrawals.partners read own withdrawals** — SELECT; roles: authenticated; USING: `(partner_id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `—`
- **partners.partners create own profile** — INSERT; roles: authenticated; USING: `—`; WITH CHECK: `(id = ( SELECT auth.uid() AS uid))`
- **partners.partners read own profile** — SELECT; roles: authenticated; USING: `(id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `—`
- **partners.partners update own profile** — UPDATE; roles: authenticated; USING: `(id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `(id = ( SELECT auth.uid() AS uid))`

Tables with RLS enabled but no policy are not listed here. The Supabase API function uses server-side service-role access; review anon/authenticated Data API exposure before adding policies.
