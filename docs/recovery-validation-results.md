# Recovery validation results

Validation run on 2026-12-30 using a fresh shallow clone of `recovery/source-inventory`.

## Repository checks
- API route smoke suite: **5/5 passed**.
- Python asset restore script: `py_compile` passed.
- Static page restore shell script: `sh -n` passed.
- Supabase migration files present: **17**.
- Public media checksum entries: **31**.
- Public Storage objects downloaded and verified by file size and SHA-256: **31/31**.

## API route smoke checks
1. `home.js`: proxy transformation matches the archived production homepage HTML.
2. `verify.js`: output matches the captured production verification page; non-GET/HEAD returns 405.
3. `verify-link.js`: injects the supplied token into the captured page template.
4. `product-verify.js`: rejects an invalid number; normalizes Bengali digits and calls `public.product.verify`.
5. `verify-link-check.js`: delegates to `public.product.verify.link`.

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

## Remaining recovery limitations
The four reconstructed routes are not byte-for-byte copies of their clipped original source. The original front-end authoring/build source and Vercel root/build settings remain unavailable from the connected metadata response. Review the reconstructions and perform a protected Preview deployment with the original settings before using this branch for production.
