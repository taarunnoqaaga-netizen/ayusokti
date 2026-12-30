# Vercel API route recovery

Captured from production deployment `dpl_6BREbxJgMBu1QGmEj9BHXRi4i5Nk` on 2026-12-30.

| Path | Recovery method | Status |
|---|---|---|
| `src/api/verify-link-check.js` | Complete Vercel file response; source bytes preserved | Exact source |
| `src/api/home.js` | Compressed homepage snapshot recovered from production `/api/home`; decompressed in Node.js | Self-contained reconstruction; no old-upstream runtime dependency |
| `src/api/product-verify.js` | Deployment source prefix + recovered Supabase action contract | Reconstructed; method, phone normalization and API delegation smoke-tested |
| `src/api/verify.js` | Live production HTML response captured and embedded as the page response | Reconstructed page wrapper; HTML output snapshot preserved |
| `src/api/verify-link.js` | Live production HTML response captured and embedded as a token template | Reconstructed page wrapper; token replacement smoke-tested |
| `src/vercel.json` | Complete deployment file response | Exact routing behavior and redirects |

## Behavior verified

- `home.js` decompresses the archived production homepage into a static HTML response. It no longer fetches the legacy upstream deployment.
- The homepage handler output is byte-for-byte identical to `archive/current-production.html.gz` after decompression.
- `/verify` page handler output matches the captured live page.
- `/api/verify-link` injects its query token into the captured live page.
- `/api/product-verify` normalizes Bengali digits, validates phone length, and delegates to `admin-api` using `public.product.verify`.
- `/api/verify-link-check` delegates to `admin-api` using `public.product.verify.link`.

Run all offline route smoke tests from the repository root:

```sh
node tests/route-smoke.mjs
```

## Limits

The source bytes for `home.js`, `product-verify.js`, `verify.js` and `verify-link.js` were clipped by the Vercel file-content connector. The repository contains working reconstructions validated against production output and backend contracts, not claims that those four files are byte-for-byte originals. The homepage source is a wrapper around the rendered production HTML snapshot, not the original authoring source or build pipeline.

## Legacy homepage upstream provenance

The original homepage proxy fetched `https://luxiva-website-ldze37r4n-taarunnoqaaga-5433.vercel.app/`. That origin was identified as deployment `dpl_5nqx1eqfTc8rMzV7yuCVv56UaXMy`. Its source tree contained only `src/api/home.js`, `src/vercel.json` and the generated `out/api/home` function. The upstream Vercel routing file is archived as `archive/upstream-vercel.json`; the upstream HTML is archived as `archive/upstream-home.html.gz`. Its source `home.js` was also clipped by the file-content connector, so no additional original front-end source was available there.
