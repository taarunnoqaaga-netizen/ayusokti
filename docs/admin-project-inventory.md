# Legacy Vercel Admin project inventory

Captured on 2026-12-30 from the connected Vercel team.

## Project identity

| Field | Value |
|---|---|
| Vercel project | `luxiva-admin` |
| Project ID | `prj_xouqmxwS3hUMgX7H5pQBK2BSunAe` |
| Git repository | `taarunnoqaaga-netizen/ayusokti` |
| Custom domain | `admin.ayusokti.com` |
| Function region | `sin1` |

## What was recovered

- The project deployment tree contains only `src/api/home.js`, `src/vercel.json`, and the generated `out/api/home` function.
- `src/vercel.json` rewrites `/` to `/api/home`.
- The source of `src/api/home.js` is truncated by the Vercel file-content connector. Its prefix reveals that it fetches an older Admin dashboard deployment, rewrites the old website origin to `https://www.ayusokti.com`, and injects the Product Authenticity management section.
- A READY direct deployment, `dpl_CvK2aDQjdU2LjBa5mjENqHMm1vxv`, returned the full dashboard HTML at its direct Vercel deployment URL. The output (112,426 bytes) is preserved in `archive/admin-dashboard-current.html.gz`.
- A standalone handler based on that rendered output is provided in `admin-recovery/api/home.js`, with a minimal Vercel config and instructions in `admin-recovery/`.
- The standalone Admin snapshot passes the local route smoke test and includes the Product Verify management section.

## Current alias problem observed

At capture time:
- `https://admin.ayusokti.com/` returned HTTP 404.
- Vercel alias metadata showed `admin.ayusokti.com` assigned to production deployment `dpl_4sP4fvfCnZA7buS7iXWZSQoGctgR`, which was created from GitHub `main` commit `1c2663ab9a9e06e3ffb5475a7ad35f92d3f79`.
- GitHub `main` currently contains only the README and the product image CSS patch, not the Admin app source.
- Direct deployment `dpl_CvK2aDQjdU2LjBa5mjENqHMm1vxv` returned HTTP 200 at its own Vercel URL, but its UI title is still `Luxiva Admin — Order Management`.

No Admin alias was reassigned during this recovery because doing so would restore a legacy-branded dashboard without a Preview review. The custom domain remains unchanged.

## Limitations

The original Admin source/build project and exact Vercel root/build settings were not available through the connected deployment API. The recovered Admin snapshot is a rendered UI backup, not the original authoring source. Before any deployment, review and replace the legacy branding, then validate authentication, orders, content management, customer chat, courier, partners and verification.
