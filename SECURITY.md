# Security Policy — StreamX

This repository is **private** and holds the full source of the StreamX
streaming platform. This document describes how credentials are handled, how
the repository is scanned before publishing, and what to do if a secret is
ever exposed.

---

## 1. What must never enter Git

| Never commit | Why | Correct location |
|---|---|---|
| `server/.env`, `client/.env`, any `.env.*` | Holds live credentials | On the developer machine only |
| `server/uploads/**` | Uploaded originals, HLS renditions, artwork | Local disk or Azure Blob |
| `server/tmp/**`, `*.log` | Runtime logs (may contain OTPs, tokens) | Local disk |
| `tools/ffmpeg/**` | ~350 MB of re-downloadable binaries | Installed per machine |
| `node_modules/`, `client/dist/` | Generated | `npm ci` / `npm run build` |
| `*.pem`, `*.key`, `*.p12`, `*.pfx` | Private keys and certificates | Secret store / Key Vault |
| `*.dump`, `*.bson`, `*.sqlite*` | Database exports | Local backup folder |

The repository `.gitignore` enforces all of the above. The tracked templates
`server/.env.example` and `client/.env.example` contain **placeholders only**.

> The access token is held in memory by the client; the refresh token is
> delivered only through the `streamx_refresh` httpOnly cookie and is stored
> hashed in the database. Neither belongs in source control.

---

## 2. Scanning before publishing

Run these from the repository root before every push:

```powershell
# 1. Make sure nothing sensitive is staged
git diff --cached --name-only

# 2. Look for credential patterns in tracked and untracked source
git grep -nIE "mongodb(\+srv)?://[^[:space:]]+:[^[:space:]]+@" -- .
git grep -nIE "AccountKey=|BEGIN [A-Z ]*PRIVATE KEY|ghp_|github_pat_|AKIA" -- .

# 3. Optional third-party scan (flags documentation placeholders as well)
npx --yes secretlint@latest "**/*"
```

`secretlint` reports **7 known false positives** — MongoDB URIs that only
contain placeholders:

| File | Line | Content |
|---|---|---|
| `docs/DEPLOYMENT.md` | 42 | `mongodb+srv://user:<encoded-password>@cluster0.example.mongodb.net/...` |
| `docs/INSTALLATION.md` | 48 | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/...` |
| `docs/MONGODB.md` | 27 | `mongodb+srv://streamx:<password>@cluster0.<id>.mongodb.net/...` |
| `docs/MONGODB.md` | 38 | percent-encoding example |
| `server/tests/unit.test.js` | 12, 17, 18 | `normalizeMongoUri()` unit-test fixtures |

None of them contains a real credential — each uses angle-bracket placeholders,
an `example.mongodb.net` host, or `localhost`.

---

## 3. If a secret was ever exposed

1. **Rotate the credential immediately** — MongoDB database user password,
   Azure storage key, Azure Communication Services key, JWT secrets, GitHub
   token, or any other credential involved.
2. **Remove it from the working tree** and add the correct ignore rule.
3. **Do not rewrite published history silently.** Tell the repository owner
   first; if the secret was pushed, the credential must be considered
   compromised even after a history rewrite.
4. For Git history inspection use `git log -p --all` and a tool such as
   `gitleaks detect --source . --redact` — always with `--redact` so values
   are never printed to a terminal or a log file.

Never paste a live credential into a chat, an issue, a commit message, or a
CI log.

---

## 4. Development defaults

The following values are intentionally public and safe for a local demo. They
are **not** valid in production — the server refuses to start when
`NODE_ENV=production` and the JWT secrets are missing.

| Where | Value | Purpose |
|---|---|---|
| `server/src/config/env.js` | `dev-only-access-secret-change-me` | Development-only JWT fallback |
| `server/src/scripts/seed.js` | `admin@streamx.dev` / `StreamX@2026` | Seeded admin account |
| `server/src/scripts/seed.js` | `demo@streamx.dev` / `Demo@2026` | Seeded demo account |

Change the seeded passwords before exposing the app to anyone:

```powershell
cd server
$env:ADMIN_EMAIL = "you@example.com"
$env:ADMIN_PASSWORD = "<a strong one-off password>"
npm run seed
```

---

## 5. Reporting a vulnerability

This repository is private. Report suspected issues to the repository owner
directly (commit author or account owner) rather than opening a public
issue. Do not include secrets in the report — reference the file path and
the credential type only.
