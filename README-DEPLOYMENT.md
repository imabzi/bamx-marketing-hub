# BAMX Marketing Hub — Deployment Guide (for IT)

This guide covers everything needed to run the application in production. No knowledge of the code is required.

* **Part A — Vercel** (how production runs today): managed database, private file storage, deploys, backups, domain, rollback.
* **Part B — Self-hosting** (alternative: Docker/VM with your own PostgreSQL and S3/Azure storage).

Secrets are never written in this document or in the repository.

---

# Part A — Vercel (current production)

## A1. Current setup

| Item | Value |
|---|---|
| Vercel team / project | `imabzi's projects` / **`bamx-marketing-hub`** |
| Production URL | **https://bamx-marketing-hub.vercel.app** (until a BAMX domain is connected, see A6) |
| Framework | Next.js 16 (App Router), Node.js 26 on Vercel Functions (Fluid compute) |
| Function region | `fra1` Frankfurt — set in `vercel.json`, next to the database and the file store |
| Database | **Prisma Postgres** (Vercel Marketplace), resource `bamx-marketing-hub-db`, region `fra1`, PostgreSQL 17, UTF-8 |
| File storage | **Vercel Blob, PRIVATE store** `bamx-marketing-hub-files`, region `fra1` (PDFs, covers, logos) |
| Sign-in | Administrator password sign-in for one member (see A5); Microsoft Entra SSO when configured |
| Preview deployments | Protected by Vercel Authentication (only signed-in team members can open them) |

```
Browser ──► Vercel Functions (Next.js, fra1)
              ├─ Prisma ORM ──► Prisma Postgres (pooled connection)       records, versions, users, activity, analytics
              └─ @vercel/blob ─► private Blob store                       original PDFs + covers (never public URLs)
Admin upload: Browser ──(direct, private, 1-day token)──► Blob incoming/… ──► server validates, renders the cover, files it
```

Nothing depends on the function's disk: every PDF, cover and record lives in the database or the Blob store, so redeploys, restarts and scaling never lose data. `STORAGE_PROVIDER=local` is refused on Vercel.

**Why uploads go directly to Blob:** Vercel Functions accept request bodies of at most 4.5 MB. The browser therefore uploads the PDF straight into the private store under a random `incoming/<uuid>.pdf` name (token issued only to signed-in Admins/Editors, PDF only, max `MAX_UPLOAD_MB`, auto-expires after 1 day); the server then reads it back, validates it with PDF.js, generates the cover and moves it into place. Locally the PDF is still sent in the request body.

**Plan note:** the project is on a *Hobby* team. Vercel's Hobby plan is for non-commercial use — for BAMX business use, move the project to a BAMX **Pro** team (Project → Settings → General → *Transfer*). Database and Blob are on free tiers (check usage in the Vercel dashboard → Storage).

## A2. Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Production / Preview | Set by | Purpose |
|---|---|---|---|
| `DATABASE_URL` | both | Prisma Postgres integration | Direct connection — used for migrations and scripts |
| `DATABASE_URL_POOLED` | both | integration | Pooled connection — used by the app for every request |
| `POSTGRES_URL`, `PRISMA_DATABASE_URL` | both | integration | Aliases (not used by the app) |
| `BLOB_READ_WRITE_TOKEN` | both | Blob store connection | Access to the private Blob store |
| `STORAGE_PROVIDER` | both | us: `vercel-blob` | Storage driver |
| `AUTH_SECRET` | both (different values) | us (random) | Session encryption. Changing it signs everyone out |
| `ADMIN_LOGIN_EMAIL` | both | us | The one member allowed to use password sign-in |
| `ADMIN_PASSWORD_HASH` | both | us (`node scripts/hash-password.mjs`) | scrypt hash of that password — never the password itself |
| `WORKSPACE_SLUG` | both | us: `bamx` | Workspace served by this deployment |
| `APP_URL`, `PUBLIC_BASE_URL` | production, **only once a custom domain is live** | IT | e.g. `https://marketing.bamx.ae`. Unset on Vercel = automatic (production domain / each Preview's own URL) |
| `AUTH_MICROSOFT_CLIENT_ID`, `_CLIENT_SECRET`, `_TENANT_ID` | production | IT | Microsoft Entra SSO (Part B §3). Redirect URI: `<APP_URL>/api/auth/callback/azure-ad` |
| `GA_MEASUREMENT_ID` | production | marketing | Optional Google Analytics 4 for the public site |
| `MAX_UPLOAD_MB` | optional | — | Default 200 |

Add or change a value: `vercel env add NAME production` (prompts for the value; use `--sensitive` for secrets), then **redeploy** — values are read at deploy time. Never put values in Git or in `.env.example`.

## A3. Deploying

Requirements: Node.js 22.13+, `npm i -g vercel`, `vercel login`, and in the project folder `vercel link --project bamx-marketing-hub`.

```bash
npm ci && npm run build                     # must pass locally first

vercel deploy --environment preview         # 1) Preview (ALWAYS pass --environment preview:
                                            #    without Git, a bare `vercel deploy` targets production)
#  → test the Preview URL (it is protected; open it while signed in to Vercel, or `vercel curl <url>/api/health`)

vercel deploy --prod                        # 2) Production → https://bamx-marketing-hub.vercel.app
vercel inspect <deployment-url> --logs      # build log;   Dashboard → Logs for runtime logs
```

The build runs `npm install` (→ `prisma generate`, PDF.js assets) and `next build`. It does **not** touch the database.

**With Git (once the GitHub repository is connected to this same project):**
* Every push to `develop` (or any branch) builds a protected Preview. Test it there.
* Merging into `main` builds Production.
* To keep untested builds off the live URLs, turn off Project → Settings → Environments → Production → *Auto-assign Custom Production Domains*. Each `main` build is then staged, and goes live only when you **Promote** it (Deployments → Promote).
* Full workflow: README-HANDOVER.md §21–22.

## A4. Database migrations (only when `prisma/schema.prisma` changed)

Migrations are applied explicitly — never automatically during a build — and always **before** deploying code that needs them:

```bash
vercel env pull .vercel/.env.production.local --environment production --yes   # private, git-ignored
node scripts/db-backup.mjs before-migration        # with BACKUP_DATABASE_URL=<production DATABASE_URL>
DATABASE_URL="<production DATABASE_URL>" npx prisma migrate deploy
DATABASE_URL="<production DATABASE_URL>" npx prisma migrate status    # "Database schema is up to date!"
```

Never run `prisma migrate dev`, `prisma migrate reset` or `prisma db push` against production. Preview and Production currently share the same database, so a Preview is a real test against real data — create test publications as **Drafts** and delete them afterwards.

## A5. Admin access

* **Now:** `/login` shows an e-mail + password form for the member in `ADMIN_LOGIN_EMAIL` (the address is recorded in the private access file, not in the repository). The password was handed over separately; only its hash is stored in Vercel. The role always comes from the database (Admin › Users & Access).
* **Change/rotate the password:** `node scripts/hash-password.mjs` → `vercel env add ADMIN_PASSWORD_HASH production --sensitive --force` (and `preview`) → redeploy.
* **Recommended:** configure Microsoft Entra SSO (Part B §3), add each colleague in Admin › Users & Access, then point `ADMIN_LOGIN_EMAIL` at a real BAMX admin (or remove both password variables to disable password sign-in).

## A6. Connecting marketing.bamx.ae (or another BAMX domain)

Nothing in the code needs to change.

1. Vercel → Project **bamx-marketing-hub** → Settings → **Domains** → *Add* `marketing.bamx.ae`.
2. At the DNS provider for `bamx.ae`, create the record Vercel shows — normally a **CNAME** `marketing` → the `…vercel-dns…com` target displayed (for an apex domain: the A record shown). Remove conflicting records for that name. HTTPS certificates are issued automatically.
3. Vercel → Environment Variables (Production): `APP_URL=https://marketing.bamx.ae`, `PUBLIC_BASE_URL=https://marketing.bamx.ae`. Redeploy (`vercel deploy --prod`).
4. If Microsoft SSO is used: add `https://marketing.bamx.ae/api/auth/callback/azure-ad` as a redirect URI in the Entra app.
5. Check: `https://marketing.bamx.ae/api/health` → `{"status":"ok"}`, open a `/publications/<slug>` link, sign in to `/admin`. Old `/#/project/<slug>` and `/p/<slug>` links keep working.

`marketing.bamx.ae` currently serves the previous site — the switch happens only when the DNS record is changed (step 2), so it can be scheduled.

## A7. Rollback

* **Code:** Vercel Dashboard → Deployments → pick the last good production deployment → **Instant Rollback** (or `vercel rollback <deployment-url>`). Takes seconds; data is not affected.
* **Data:** records are restored from a backup with `scripts/db-restore.mjs` (insert-only: it never overwrites or deletes); files with `scripts/storage-to-blob.mjs`. Prisma Postgres also keeps provider backups (Prisma Console: `vercel integration open prisma`).
* Migrations are forward-only: when rolling back code across a schema change, keep the newer schema (additive changes are compatible) or restore the database backup taken before the migration.

## A8. Backups

| What | Command (production values from `vercel env pull`, see A4) |
|---|---|
| Database (all tables, JSON, consistent snapshot) | `BACKUP_DATABASE_URL="<DATABASE_URL>" node scripts/db-backup.mjs production` |
| Files (all PDFs/covers from the private Blob store) | `BLOB_READ_WRITE_TOKEN="<token>" node scripts/blob-backup.mjs backups/<same folder>` |
| Restore records into a migrated database | `RESTORE_DATABASE_URL="<url>" node scripts/db-restore.mjs backups/<folder> [--dry-run]` |
| Restore/move files into a Blob store | `BLOB_READ_WRITE_TOKEN="<token>" node scripts/storage-to-blob.mjs backups/<folder>/files backups/<folder>` |
| Prove two databases hold identical data | `node scripts/db-compare.mjs "<url A>" "<url B>"` |

`backups/` is excluded from Git and from deployments — it contains personal data (users, activity); store copies in a private, access-controlled location. Run database + file backups together. Storage keys are identical across local disk, Blob, S3 and Azure, so a backup can be restored to any provider.

## A9. Health and logs

* `GET /api/health` → `200 {"status":"ok"}` (503 if the database is unreachable). The public home page keeps working (without the publications section) during a database outage.
* Runtime logs: Vercel Dashboard → Project → **Logs** (filter by status 500 or `[upload]`, `[api]`, `[home]`). Build logs: `vercel inspect <url> --logs`.

---

# Part B — Self-hosting (alternative)

## 1. What you are deploying

| Component | Requirement |
|---|---|
| Application | One Node.js web server (stateless — run one or more instances) |
| Database | PostgreSQL 14 or newer |
| File storage | A **private** S3 bucket (AWS S3, MinIO, …) **or** an Azure Blob container **or** a persistent disk |
| Sign-in | Microsoft Entra ID (Azure AD) app registration |
| Runtime | Node.js **22.13+** (or 24), or the provided Docker image |

URLs (example domain `marketing.bamx.ae` — the domain is configuration, never hard-coded):

| URL | Who | Login |
|---|---|---|
| `https://marketing.bamx.ae/` | Marketing Hub home: projects + Digital Publications | none |
| `https://marketing.bamx.ae/projects/<slug>` | Project materials (old `/#/project/<slug>` links redirect) | none |
| `https://marketing.bamx.ae/publications` | Publication library | none |
| `https://marketing.bamx.ae/publications/<slug>` | Flipbook (e.g. `/publications/horizon-october-2026`); `/p/<slug>` redirects here | none |
| `https://marketing.bamx.ae/admin` | BAMX staff dashboard | Microsoft SSO |
| `https://marketing.bamx.ae/api/health` | Health check (200 = OK, 503 = database unreachable) | none |
| `/sitemap.xml`, `/robots.txt` | Search engines (generated from `PUBLIC_BASE_URL`) | none |

Public links point to the *publication record*, never to a file, so they stay valid when a PDF is replaced.

---

## 2. Environment variables

Set these in the container/orchestrator or a `.env` file next to the app. **Never commit real values.** A template is in `.env.example`.

| Variable | Required | Description |
|---|---|---|
| `APP_URL` | yes | Public origin, no trailing slash, e.g. `https://marketing.bamx.ae`. Used for sign-in callbacks. |
| `PUBLIC_BASE_URL` | no | Base for public links and QR codes if different from `APP_URL`. Can also be set in Admin › Settings. |
| `DATABASE_URL` | yes | `postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require`. The database **must use UTF8 encoding** (the default on Linux/managed PostgreSQL; check with `SHOW server_encoding;`) — otherwise Arabic and other non-Latin titles or file names fail. |
| `AUTH_SECRET` | yes | Random secret for session encryption. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Changing it signs everyone out. |
| `AUTH_MICROSOFT_CLIENT_ID` | yes* | Entra app (client) ID |
| `AUTH_MICROSOFT_CLIENT_SECRET` | yes* | Entra client secret (value, not ID) |
| `AUTH_MICROSOFT_TENANT_ID` | yes* | Entra directory (tenant) ID |
| `WORKSPACE_SLUG` | no | Defaults to `bamx` |
| `SEED_ADMIN_EMAIL` | first run | E-mail that becomes the first ADMIN when seeding |
| `STORAGE_PROVIDER` | yes | `s3`, `azure`, `local` (or `vercel-blob`, see Part A) |
| `STORAGE_BUCKET`, `STORAGE_REGION` | s3 | Bucket name and region |
| `STORAGE_ENDPOINT` | s3 (non-AWS) | e.g. `https://minio.internal:9000`; leave empty for AWS |
| `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | s3 | Leave empty on AWS to use the instance/IAM role |
| `STORAGE_FORCE_PATH_STYLE` | s3 | `true` for MinIO and most self-hosted S3 |
| `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_STORAGE_CONTAINER` | azure | Connection string and container name |
| `STORAGE_LOCAL_DIR` | local | Directory on a persistent volume (Docker default `/app/storage`) |
| `MAX_UPLOAD_MB` | no | Upload limit, default `200` |
| `GA_MEASUREMENT_ID` | no | Google Analytics 4 ID for the public site (e.g. the existing `G-DLLKGZD9T6`). Read at runtime; never loaded in the admin. Keeps the old site's `project_click` / `material_click` events and adds `publication_view`. |
| `DEV_AUTH_ENABLED` | no | Development-only sign-in. **Ignored automatically in production builds** — it cannot be enabled on a production server. |

| `ADMIN_LOGIN_EMAIL`, `ADMIN_PASSWORD_HASH` | no | Optional password sign-in for one existing member (Part A §A5) |

\* Without the Microsoft variables (or the password sign-in) nobody can sign in to the dashboard in production (public links still work).

---

## 3. Microsoft Entra ID (single sign-on)

1. Entra admin center → **App registrations → New registration**
   * Name: `BAMX Publications Hub`
   * Supported account types: *Accounts in this organizational directory only*
   * Redirect URI (Web): `https://marketing.bamx.ae/api/auth/callback/azure-ad`
2. **Certificates & secrets → New client secret** → copy the *Value* into `AUTH_MICROSOFT_CLIENT_SECRET`.
3. **Overview** → copy *Application (client) ID* and *Directory (tenant) ID*.
4. **API permissions**: the default `User.Read` (delegated) is enough; grant admin consent if your tenant requires it. The app requests `openid profile email`.
5. Optional: *Enterprise applications → the app → Properties → Assignment required = Yes* to restrict who can attempt sign-in.

**Who gets access?** Signing in with Microsoft is not enough on its own. A person must either

* be added under **Admin › Users & Access** (by their e-mail), or
* have an e-mail domain listed in **Admin › Settings › Auto-join e-mail domains** (they join with the role chosen there, *Viewer* by default).

The first admin comes from `SEED_ADMIN_EMAIL` (see step 5).

---

## 4. Storage

Uploaded PDFs, covers and all versions are stored privately. The application streams files after checking permissions; **the bucket/container must not allow public access**.

Object layout (server-generated keys; user file names are never used as paths):

```
<workspace-id>/publications/<publication-id>/versions/<n>/original.pdf
<workspace-id>/publications/<publication-id>/versions/<n>/cover.jpg
<workspace-id>/uploads/<upload-id>/…          (temporary, removed after 24 h if unused)
<workspace-id>/branding/logo-<id>.png
```

* **AWS S3:** create a bucket with *Block all public access* on, enable default encryption. Grant the app `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, `s3:ListBucket` on that bucket only. Prefer an IAM role over access keys.
* **MinIO / S3-compatible:** create a private bucket and a user with read/write on it; set `STORAGE_ENDPOINT` and `STORAGE_FORCE_PATH_STYLE=true`.
* **Azure Blob:** create a container with *Private (no anonymous access)*; use a connection string for a storage account (or a key with access to that container).
* **Local disk:** only for single-server installs. Mount a persistent, backed-up volume at `STORAGE_LOCAL_DIR`.

---

## 5. First deployment

### With Docker (recommended)

```bash
docker build --target runner -t bamx-publications:1.0.0 .
docker build --target builder -t bamx-publications-tools:1.0.0 .   # migrations/seed image

# 1) Database schema (run on every release before starting the new app version)
docker run --rm -e DATABASE_URL=… bamx-publications-tools:1.0.0 npx prisma migrate deploy
# 2) First run only: workspace + first admin
docker run --rm -e DATABASE_URL=… -e NODE_ENV=production -e SEED_ADMIN_EMAIL=it.admin@bamx.com \
  bamx-publications-tools:1.0.0 npx prisma db seed
# 3) App
docker run -d --name bamx-publications -p 3000:3000 --env-file /etc/bamx/publications.env bamx-publications:1.0.0
```

A complete trial stack (PostgreSQL + MinIO + migrations + app) is in `docker-compose.yml`:

```bash
cp .env.example .env      # set AUTH_SECRET, Microsoft values, SEED_ADMIN_EMAIL
docker compose up -d --build
```

The image runs as a non-root user, listens on port 3000 and has a built-in health check (`/api/health`).

### Without Docker

```bash
node --version            # 22.13+ required
npm ci                    # also generates the Prisma client and PDF.js assets
npm run build
npx prisma migrate deploy
NODE_ENV=production SEED_ADMIN_EMAIL=it.admin@bamx.com npx prisma db seed   # first run only
npm run start             # or: node .next/standalone/server.js (copy .next/static and public next to it)
```

Use a process manager (systemd, PM2, IIS + iisnode, …) to keep it running.

---

## 6. Reverse proxy

* Terminate TLS at the proxy and forward to port 3000.
* Pass `Host`, `X-Forwarded-Proto` and `X-Forwarded-For`. `APP_URL` must be the external `https://` URL.
* **Allow large uploads** and don't buffer them: e.g. nginx

  ```nginx
  client_max_body_size 210m;          # MAX_UPLOAD_MB + a little
  proxy_request_buffering off;
  proxy_read_timeout 300s;            # processing of very large PDFs
  ```

  IIS/ARR: raise `maxAllowedContentLength`; Azure Front Door/App Gateway: raise the request body limit.
* Keep `Range` request headers and `Content-Range` response headers intact, and don't compress `/api/publications/*/pdf` or `/api/public/p/*/pdf` — the flipbook loads PDFs in byte ranges (a 90-page, 23 MB magazine shows its cover after the first ~0.5 MB).
* Optional: a CDN may cache `/_next/static/*` and `/pdfjs/*` (immutable assets). Do **not** cache `/admin`, `/api/publications/*` or `/api/uploads`.
* Public flipbooks can be embedded in other websites with an `<iframe>`; the admin area cannot be framed by other sites.

---

## 7. Backups and data safety

| What | How | Note |
|---|---|---|
| PostgreSQL | Daily `pg_dump` / managed backups with point-in-time recovery | Holds publications, versions, users, activity, analytics |
| Object storage | Enable bucket **versioning** + replication / soft-delete for Azure | Holds all PDFs and covers |
| `AUTH_SECRET`, Entra secret | Store in your secret manager | Rotate the Entra secret before it expires |

* Back up database and storage **together** (same schedule) so records and files match.
* The application **never deletes old PDF versions automatically**. Versions are only removed when an Admin permanently deletes a whole publication (typed confirmation required). Archiving keeps everything.
* Unused temporary uploads (`<workspace>/uploads/…`) are removed after 24 hours.
* Restore test: restore DB + bucket to a staging environment and open a few `/publications/<slug>` links.

---

## 8. Upgrades

1. Build the new image(s).
2. Run `npx prisma migrate deploy` with the tools image (migrations are forward-only and safe to re-run).
3. Replace the app container(s). Sessions survive as long as `AUTH_SECRET` is unchanged.

## 9. Operations checklist

- [ ] `/api/health` returns 200 behind the proxy
- [ ] Sign-in with Microsoft works; the seeded admin can open **Users & Access**
- [ ] Upload a test PDF, publish it, open the `/publications/<slug>` link in a private window and check it appears on the home page
- [ ] Bucket/container is not publicly listable
- [ ] Backups scheduled for both database and storage
- [ ] Entra client secret expiry in the team calendar

## 10. Privacy notes

Viewer analytics are first-party: an anonymous per-browser-tab id, page numbers, device type, referrer host, and a country code **only** if your proxy/CDN adds `CF-IPCountry` or `X-Country-Code`. No cookies are set for public readers and no IP addresses are stored. Analytics can be switched off in **Admin › Settings**.

## 11. Editing the Marketing Hub content

* **Publications** are managed only in the Admin (`/admin`). Publish → they appear on the home carousel, `/publications` and their own URL; unpublish/archive → they disappear. Unlisted publications are reachable by link only.
* **Projects and material links** (brochures, payment plans, fact sheets, SharePoint folders, YouTube films, Company Profile, contact details) are in `src/content/marketingHub.ts` — the same "edit one file" model as the previous site's `config.js`. Project images live in `public/marketing/`. A rebuild/redeploy publishes the change.
