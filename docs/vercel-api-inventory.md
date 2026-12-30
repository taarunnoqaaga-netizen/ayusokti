# Vercel route source recovery status

The recovered Vercel deployment manifest contains these routes:

| Route source | Status |
|---|---|
| `src/api/verify-link-check.js` | Exact source recovered and committed |
| `src/vercel.json` | Exact rewrite/redirect configuration recovered and committed |
| `src/api/home.js` | Source response was truncated by the Vercel file-content API; homepage output snapshot is archived instead |
| `src/api/product-verify.js` | Source response was truncated; endpoint behavior is also implemented in Supabase `admin-api` (`public.product.verify`) |
| `src/api/verify.js` | Source response was truncated; rendered public `/verify` page is archived |
| `src/api/verify-link.js` | Source response was truncated; rendered token-link template is archived |

The archived pages are recovery snapshots, not replacements for the serverless source. Do not deploy this branch until the remaining routes have been recovered or deliberately rewritten and Preview-tested.
