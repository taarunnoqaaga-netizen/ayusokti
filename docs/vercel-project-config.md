# Vercel project configuration inventory

Captured on 2026-12-30 from the connected Vercel project metadata. This is a metadata inventory, not a project configuration change.

| Field | Observed value |
|---|---|
| Project name | `luxiva-website` (the current Vercel project label is still legacy) |
| Project ID | `prj_WDUfXwb10w2QTg6zjsqxG8F2hsOP` |
| Team | `taarunnoqaaga-5433` |
| Plan | Hobby |
| Node.js runtime | `26.x` |
| Framework | `null` / not auto-detected |
| Default Function region | `sin1` |
| Default Function timeout | `300 seconds` |
| Git provider/repository | GitHub: `taarunnoqaaga-netizen/ayusokti` |
| Public domains reported by Vercel | `www.ayusokti.com`, `ayusokti.com`, plus legacy Vercel domains |

Vercel's Git deployment context listed both `luxiva-website` and `luxiva-admin` as linked to the same GitHub repository. A recent production deployment record was created from the GitHub `main` branch. This recovery work stays on `recovery/source-inventory`; do not change the production branch or project settings as part of source recovery.

## What the metadata endpoint did not return

The connected project metadata response did not expose the configured root directory, install command, build command, output directory, or production branch setting. Those values remain unverified; they are intentionally not guessed or overwritten.

## Environment variable names

Vercel environment-variable metadata showed these names targeted at production, preview and development:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Only names and target environments were read. No decrypted variable values were retrieved. Supabase runtime variables belong in Supabase Function secrets, not Git. See `docs/environment-variable-names.md` and `.env.example` for safe placeholders.

## Deployment caution

Vercel's project metadata returned `live: false` and a latest deployment whose target was not production, while an older READY deployment was explicitly assigned the Ayusokti domains. Therefore verify the actual website routes before any alias or production promotion. The recovery branch is not a validated production source.
