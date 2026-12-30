# Recovery validation results

Validation run on 2026-12-30 using a fresh shallow clone of `recovery/source-inventory`.

## Repository checks
- API route smoke suite: **6/6 passed**.
- Python asset restore script: `py_compile` passed.
- Static page restore shell script: `sh -n` passed.
- Supabase migration files present: **17**.
- Public media checksum entries: **31**.
- Public Storage objects downloaded and verified by file size and SHA-256: **31/31**.

## API route smoke checks
1. `home.js`: decompresses and serves the homepage snapshot; output matches the archived production homepage byte-for-byte without an upstream network dependency.
2. `verify.js`: output matches the captured production verification page; non-GET/HEAD returns 405.
3. `verify-link.js`: injects the supplied token into the captured page template.
4. `product-verify.js`: rejects an invalid number; normalizes Bengali digits and calls `public.product.verify`.
5. `verify-link-check.js`: delegates to `public.product.verify.link`.
6. `admin-recovery/api/home.js`: serves the captured Admin dashboard HTML; output matches `archive/admin-dashboard-current.html.gz` exactly and rejects non-GET/HEAD requests with 405.

## Production read-only checks

Requests were made after the GitHub recovery work. The product-verification POST used a test number that was not in the allowlist; it did not create or modify any record.

| URL / request | Result |
|---|---:|
| `https://www.ayusokti.com/` | HTTP 200 |
| `https://ayusokti.com/` | HTTP 200 after redirect |
| `https://www.ayusokti.com/verify` | HTTP 200 |
| `https://www.ayusokti.com/api/verify-link` | HTTP 200 |
| `POST /api/product-verify` with an unlisted test phone | HTTP 200, `not_verified` |
| `GET /api/verify-link-check` | HTTP 405 (POST-only endpoint, expected) |

No production deployment, alias assignment, database mutation, environment-variable edit, or project-setting change was made during these validation checks.

## Preview deployment status
A Vercel Preview deployment was requested from the recovery branch, but Vercel rejected the deployment creation with HTTP 402 because the team's daily deployment API quota (100 per day) had been reached. No preview deployment was created, and no production domain was touched.

## Remaining recovery limitations
The four reconstructed routes are not byte-for-byte copies of their clipped original source. The original front-end authoring/build source and Vercel root/build settings remain unavailable from the connected metadata response. The branch passes local smoke tests but requires a Vercel Preview build and review before it can be considered a verified deployable mirror.
