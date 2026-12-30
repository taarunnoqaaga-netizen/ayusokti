# Admin dashboard recovery snapshot

This folder contains a standalone Vercel API handler that serves the captured Admin dashboard HTML snapshot.

## Use
Set the Vercel project root directory to `admin-recovery` only in a separate Preview or separate recovery project. Do not change the existing production project setting until it has been reviewed.

The handler serves the rendered HTML captured from deployment `dpl_CvK2aDQjdU2LjBa5mjENqHMm1vxv` on 2026-12-30. The exact gzip archive is stored at `archive/admin-dashboard-current.html.gz`.

## Important limitations
- This is the rendered UI, not the original authoring source.
- The captured page title is `Luxiva Admin — Order Management`; the legacy branding has not been changed in this recovery snapshot.
- The page loads data through the existing Ayusokti Supabase project and expects the original project environment to be configured.
- The separate `admin.ayusokti.com` alias was found serving HTTP 404 at the time of recovery; no alias was changed.
- Do not promote this snapshot to production without validating authentication, all admin actions, uploads, order management, verification controls, partner controls and messaging in a Preview environment.
