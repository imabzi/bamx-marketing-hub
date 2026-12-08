# BAMX Marketing Hub — Developer Handover

This document lets a developer install, configure, build, deploy and maintain the project without prior knowledge of it.
It contains **no passwords, tokens, hashes or connection strings**: those are handed over separately through an authorised, secure channel.

Related documents:

* [README.md](README.md): short project overview and the code map ("where is what").
* [README-DEPLOYMENT.md](README-DEPLOYMENT.md): operations guide for IT (Vercel, self-hosting, backups, domain, rollback).
* [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) and [docs/MARKETING_HUB_PLAN.md](docs/MARKETING_HUB_PLAN.md): design notes.

---

## 1. Project overview

The BAMX Marketing Hub is one web application with three parts:

| Part | URL | Audience |
|---|---|---|
| Marketing Hub: company profile, project pages with downloadable materials and films | `/`, `/projects/<slug>` | Partners and agents (public) |
| Digital publications, podcasts and social media: public library and page-flip PDF viewer | `/publications`, `/publications/<slug>`, `/podcasts`, `/social-media` | Public |
| Admin: upload and version PDFs, collections, podcasts, social posts, users and roles, settings, activity, analytics | `/admin/**` | BAMX staff (signed in) |

* Everything the public sees under Publications, Podcasts and Social Media comes from the database: publishing in the Admin is all it takes.
* Project cards, project materials and links are code-managed content in `src/content/marketingHub.ts`, with images in `public/marketing/`.
* The production site runs on Vercel at **https://bamx-marketing-hub.vercel.app**. The planned public domain is **marketing.bamx.ae** (section 16).

## 2. Technology stack

| Layer | Technology (version in `package.json`) |
|---|---|
| Framework | Next.js 16.4 (App Router, Turbopack, `src/proxy.ts`), React 19.3, TypeScript 5.9 |
| Runtime | Node.js ≥ 22.13 (Vercel uses Node 26.x) |
| Database | PostgreSQL (production: Prisma Postgres on Vercel; local: embedded PostgreSQL 18) via Prisma ORM 7.10 with `@prisma/adapter-pg` / `pg` |
| Auth | next-auth 4 (JWT sessions, 8 h). Providers: administrator password (scrypt hash), Microsoft Entra ID (optional), development sign-in (non-production only) |
| File storage | Pluggable drivers: local disk, **Vercel Blob (private, production)**, S3-compatible, Azure Blob |
| PDF | `pdfjs-dist` 6.4 (server-side validation and cover rendering with `@napi-rs/canvas`; client-side rendering), `page-flip` 2.0.7 (flip effect) |
| Images | `next/image` with `sharp` (WebP/AVIF, quality 85 for renders and the logo) |
| Validation | `zod` 4 |
| Fonts | Self-hosted Geist and Libre Caslon Display (`public/fonts`, OFL licence) |
| Tooling | ESLint 10 + `eslint-config-next` (core-web-vitals and TypeScript), `tsx`, `embedded-postgres` |

## 3. Project architecture

```
Browser ──► Next.js (Vercel Functions, region fra1  |  or Node server / Docker)
              ├─ Server components & route handlers (src/app)
              │    ├─ Prisma ──► PostgreSQL          records, versions, users, roles, activity, analytics
              │    └─ storage driver ──► Blob/S3/Azure/local disk   original PDFs, covers, logos, thumbnails (private)
              └─ src/proxy.ts                        protects /admin/** (redirects to /login without a session)
```

* **Authorisation is enforced on the server.** Every API route and admin page checks a permission from `src/lib/permissions.ts` through `apiMember()` / `requirePagePermission()` (`src/lib/session.ts`). The UI only hides what the server would refuse anyway.
* **Files are private.**
  * PDFs are streamed by route handlers as byte ranges (`/api/public/p/<slug>/pdf` for published items, `/api/publications/<id>/pdf` for members). No public storage URLs are ever exposed.
  * Storage keys are always `<workspaceId>/…` and never derived from user file names (`assertValidKey` guards against path traversal).
* **Stable public links.**
  * `/publications/<slug>` belongs to the publication record. *Replace PDF* adds a new version; *Restore* re-activates an old one. The link never changes.
  * `/p/<slug>` redirects (308) to `/publications/<slug>`.
* **Uploads.**
  * Locally and when self-hosted, the PDF is sent in the request body.
  * On Vercel, requests are limited to 4.5 MB, so the browser uploads straight to the private Blob store under `incoming/<uuid>.pdf`. The server then validates the file with PDF.js, renders the cover and moves it into place.

## 4. Folder structure

```
bamx-marketing-hub/
├─ src/
│  ├─ app/
│  │  ├─ (public)/          public site: home, projects, publications, podcasts, social media
│  │  ├─ (viewer)/          full-screen public flipbook /publications/[slug]
│  │  ├─ admin/             admin shell, pages and admin preview
│  │  ├─ api/               route handlers (admin APIs, public APIs under api/public, auth, health)
│  │  ├─ login/             sign-in page
│  │  ├─ layout.tsx, fonts.css, globals.css, robots.ts, sitemap.ts
│  ├─ components/           ui/ (design system), flipbook/, publications/, public/, content/
│  ├─ content/              marketingHub.ts (projects and materials), images.ts (image sizes and quality)
│  ├─ lib/                  auth, env, permissions, session, storage/, pdfInspect, validation, queries …
│  ├─ generated/prisma/     Prisma client (generated by `npm install`; not in Git)
│  └─ proxy.ts              admin route protection
├─ prisma/                  schema.prisma, migrations/, seed.ts
├─ public/                  fonts/, marketing/ (renders and logo), pdfjs/ (copied at install; not in Git)
├─ scripts/                 dev DB, backup/restore/compare, storage import/export, hash-password, import/delete tools
├─ docs/                    design notes
├─ Dockerfile, docker-compose.yml          self-hosting
├─ vercel.json, next.config.ts, eslint.config.mjs, tsconfig.json, prisma.config.ts
├─ .env.example             configuration template (no secrets)
└─ README.md, README-DEPLOYMENT.md, README-HANDOVER.md
```

Never in Git or in a delivery package: `node_modules`, `.next`, `.env*` (except `.env.example`), `.vercel`, `.dev-db`, `storage`, `backups`, `imports`, logs and `*-PRIVATE.*`. See `.gitignore`, `.vercelignore` and `.dockerignore`.

## 5. System requirements

| | Minimum |
|---|---|
| Node.js | 22.13 or newer (24 or 26 recommended); npm 10+ |
| OS (development) | Windows 10/11, macOS or Linux. The embedded PostgreSQL ships binaries for all three |
| PostgreSQL (production) | 15+ with **UTF8** encoding (Prisma Postgres on Vercel today) |
| Storage (production) | Vercel Blob (private), S3-compatible bucket or Azure Blob container |
| Memory | 1 GB for the app server; PDF validation of very large files benefits from 2 GB |
| Browsers supported | Current Chrome, Edge, Firefox and Safari (desktop and mobile) |

## 6. Local installation instructions

```bash
git clone <repository-url> bamx-marketing-hub      # see section 21
cd bamx-marketing-hub
npm ci                                             # section 7
cp .env.example .env                               # section 8: set at least AUTH_SECRET
npm run db:dev                                     # terminal 1: local PostgreSQL on port 54329 (data in ./.dev-db)
npx prisma migrate deploy                          # terminal 2: create the tables
npm run db:seed                                    # workspace, dev users (Admin/Editor/Viewer), sample collections
npm run dev                                        # http://localhost:3000
```

With `DEV_AUTH_ENABLED=true`, open <http://localhost:3000/login> and choose a seeded development user. Development sign-in is technically impossible in production (section 17).

## 7. Dependency installation

* Use **`npm ci`**: it installs exactly what `package-lock.json` pins. Use `npm install <pkg>` only when deliberately changing dependencies, and commit the updated lockfile.
* `postinstall` runs `prisma generate` (Prisma client into `src/generated/prisma`) and `scripts/copy-pdfjs-assets.mjs` (PDF.js worker, cMaps and fonts into `public/pdfjs`). Both outputs are generated and must not be edited.
* Native packages (`@napi-rs/canvas`, `sharp`, `@embedded-postgres/*`) install prebuilt binaries for the current OS/CPU. Run `npm ci` on the target platform rather than copying `node_modules` between machines.

## 8. Environment variable configuration

`.env.example` documents every variable. The most important:

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection (direct). Used by migrations and scripts, and by the app if no pooled URL is set |
| `DATABASE_URL_POOLED` | Vercel | Pooled connection used by the app at runtime when present |
| `AUTH_SECRET` | yes | Long random string (`openssl rand -base64 32`). Changing it signs everyone out |
| `APP_URL`, `PUBLIC_BASE_URL` | production with own domain | e.g. `https://marketing.bamx.ae`. Leave unset on Vercel until a custom domain is live (automatic) |
| `WORKSPACE_SLUG` | yes | `bamx` |
| `STORAGE_PROVIDER` | yes | `local` (development / single server), `vercel-blob`, `s3` or `azure`. `local` is refused on Vercel |
| `STORAGE_LOCAL_DIR` | local | Must be an **absolute** path when running the standalone server |
| `BLOB_READ_WRITE_TOKEN` | vercel-blob | Set by the Vercel Blob integration |
| `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_FORCE_PATH_STYLE` | s3 | S3 / MinIO / R2 |
| `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_STORAGE_CONTAINER` | azure | Azure Blob |
| `ADMIN_LOGIN_EMAIL`, `ADMIN_PASSWORD_HASH` | optional | Administrator password sign-in (section 17) |
| `AUTH_MICROSOFT_CLIENT_ID`, `AUTH_MICROSOFT_CLIENT_SECRET`, `AUTH_MICROSOFT_TENANT_ID` | optional | Microsoft Entra ID SSO |
| `DEV_AUTH_ENABLED` | development only | Ignored whenever `NODE_ENV=production` |
| `MAX_UPLOAD_MB` | optional | Default 200. A reverse proxy must allow the same body size |

The `$` characters in `ADMIN_PASSWORD_HASH` need care. In a **Next.js `.env` file**, escape each `$` as `\$` (`scripts/hash-password.mjs` prints that form), otherwise the value is cut at the first `$`. In a **Docker Compose `.env`**, wrap the value in single quotes. In **Vercel or other platform settings**, paste the plain hash. If the value is malformed, the server logs a warning at start.

## 9. Database setup

* **Local:** `npm run db:dev` starts an embedded PostgreSQL 18 (`bamx`/`bamx`, database `bamx_publications`, port `DEV_DB_PORT` or 54329). Its data lives in `./.dev-db`, and Ctrl+C stops it cleanly. You can also point `DATABASE_URL` at any local PostgreSQL.
* **Production:** a managed PostgreSQL with UTF8 encoding (Prisma Postgres on Vercel today, resource `bamx-marketing-hub-db`, region fra1).
* **First run on an empty database:** `npx prisma migrate deploy`, then `npm run db:seed`. In production the seed only creates the workspace, plus `SEED_ADMIN_EMAIL` as an Admin if set. Dev users are created only outside production or with `SEED_DEV_DATA=true`, and the seed never creates publications.
* Data model: `prisma/schema.prisma`. The tables are Workspace, User, WorkspaceMember (role), Collection, Publication, PublicationVersion, Upload, ActivityLog, AnalyticsEvent, Podcast and SocialPost.

## 10. Database migration instructions

| Situation | Command |
|---|---|
| You changed `prisma/schema.prisma` (development) | `npm run db:migrate:dev -- --name <short-name>`: creates `prisma/migrations/<timestamp>_<name>/migration.sql`. Commit it |
| Apply migrations (any environment) | `npm run db:migrate` (`prisma migrate deploy`) |
| Check state | `npx prisma migrate status` |

Rules for production:

* Back up first (section 20).
* Apply migrations **before** deploying code that needs them. Migrations are never run automatically by the build.
* Prefer additive changes. **Never** run `prisma migrate reset`, `prisma db push` or `migrate dev` against production.

## 11. Existing data migration instructions

To move the existing publications, users and files to a new environment (for example a new database or storage provider):

1. **Export** from the source:
   * `BACKUP_DATABASE_URL="<source DATABASE_URL>" node scripts/db-backup.mjs <label>` writes a consistent JSON snapshot of every table to `backups/<label>-<timestamp>/`.
   * Files from Vercel Blob: `BLOB_READ_WRITE_TOKEN="<token>" node scripts/blob-backup.mjs backups/<folder>`.
   * With local storage, `db-backup.mjs` copies `storage/` into the backup.
2. **Prepare the target:** `DATABASE_URL="<target>" npx prisma migrate deploy` (empty, migrated database).
3. **Import records:** `RESTORE_DATABASE_URL="<target>" node scripts/db-restore.mjs backups/<folder> --dry-run`, then run it again without `--dry-run`. It is insert-only: it never overwrites or deletes.
4. **Import files** into the configured storage driver:
   * Any driver: `node --env-file=<target env> --import tsx scripts/storage-import.ts backups/<folder>/files [--dry-run]`, then `… --verify backups/<folder>` to check that every key referenced by the database exists.
   * Vercel Blob only: `scripts/storage-to-blob.mjs`.
5. **Verify:** `node scripts/db-compare.mjs "<source>" "<target>"` proves both databases hold identical rows. Then open the admin and a few public `/publications/<slug>` links.

Storage keys are identical across all drivers, so a backup made on one provider restores to any other.

## 12. Local development commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server (http://localhost:3000) |
| `npm run db:dev` | Embedded local PostgreSQL |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm run build` | Production build (also type-checks) |
| `npm run db:migrate` / `db:migrate:dev` / `db:seed` / `db:studio` | Database |
| `node scripts/hash-password.mjs ["<password>"] [--out <file>]` | Create an `ADMIN_PASSWORD_HASH`. Without an argument it generates a strong password and prints password + hash (use `--out` to write them to a private file instead of the terminal) |
| `node scripts/db-backup.mjs`, `db-restore.mjs`, `db-compare.mjs`, `blob-backup.mjs`, `storage-to-blob.mjs`, `storage-import.ts` | Backup, restore and migration tools (section 20) |
| `npx tsx scripts/import-publication.ts` / `delete-publications.ts` | Bulk import / guarded bulk delete (read the header of each script first) |

There is no automated unit-test suite yet (section 25). Quality gates are `npm run typecheck`, `npm run lint` and `npm run build`, plus the manual end-to-end checklist in section 18.

## 13. Production build instructions

```bash
npm ci
npm run typecheck && npm run lint
npm run build            # next build: output: 'standalone' → .next/standalone
```

* The build needs no database or storage access and never runs migrations.
* `next.config.ts` sets:
  * security headers (HSTS, frame, referrer and content-type options, and others)
  * `poweredByHeader: false`
  * image qualities `[75, 85]`
  * `outputFileTracingIncludes`: the PDF.js assets, the canvas binaries, and the `sharp` libvips DLLs. Without these, image optimisation silently falls back to the original images on Windows.

## 14. Production startup instructions

* **Vercel:** no startup step. Vercel builds and runs the app (section 22).
* **Node server (standalone):**
  ```bash
  npm run build
  cp -r public .next/standalone/public
  cp -r .next/static .next/standalone/.next/static
  cd .next/standalone && PORT=3000 HOSTNAME=0.0.0.0 NODE_ENV=production node server.js
  ```
  Notes:
  * Provide the environment variables through the process manager (systemd, PM2) or an `.env` file in `.next/standalone`.
  * `STORAGE_LOCAL_DIR` must be absolute, because `server.js` changes its working directory.
  * `npm start` (`next start`) is not supported with standalone output.
* **Docker:**
  ```bash
  docker compose run --rm app npx prisma migrate deploy
  docker compose up -d
  ```
  See `Dockerfile`, `docker-compose.yml` and README-DEPLOYMENT.md Part B §5.
* **Health check:** `GET /api/health` returns `200 {"status":"ok"}`, or `503` if the database is unreachable.

## 15. Hosting and server configuration

* **Current hosting:** Vercel, Fluid compute, function region `fra1` (`vercel.json`), next to the database and the Blob store.
* **Self-hosting alternative:** any Linux VM or container host with Node 22+, a reverse proxy (nginx or Caddy) with TLS, PostgreSQL and S3- or Azure-compatible storage.
* **Reverse proxy:**
  * Allow uploads up to `MAX_UPLOAD_MB`, e.g. `client_max_body_size 210m`.
  * Proxy timeouts of at least 120 s for large PDF validation.
  * Forward `X-Forwarded-Proto` and `Host`.
* **Plan note:** the Vercel project is on a Hobby team, which is meant for non-commercial use. For production business use, transfer it to a BAMX Pro team: Project → Settings → General → Transfer. This keeps the project, its domains, environment variables and storage connections.

## 16. Domain configuration

Target domain: **marketing.bamx.ae**. No code change is needed.

1. Vercel → Project `bamx-marketing-hub` → Settings → Domains → add `marketing.bamx.ae`.
2. At the DNS provider of `bamx.ae`, create the record Vercel shows (normally `CNAME marketing → <target>.vercel-dns…`). The switch happens only when DNS changes, so it can be scheduled; the current site keeps serving until then.
3. Production environment variables: `APP_URL` and `PUBLIC_BASE_URL` = `https://marketing.bamx.ae`. Then deploy.
4. With Microsoft SSO, add the redirect URI `https://marketing.bamx.ae/api/auth/callback/azure-ad`.
5. Verify `/api/health`, a `/publications/<slug>` link, the admin sign-in and the sitemap. `/sitemap.xml` uses Admin → Settings → *Public base URL* if set, otherwise `PUBLIC_BASE_URL`.

`bamx-marketing-hub.vercel.app` keeps working after the custom domain is added.

## 17. Authentication setup

| Method | When | How |
|---|---|---|
| **Administrator password** | Active in production today | `ADMIN_LOGIN_EMAIL` + `ADMIN_PASSWORD_HASH`. The e-mail must belong to an existing workspace member; the role still comes from the database |
| **Microsoft Entra ID** | Recommended for all staff | Register an app in Entra. Redirect URI `<APP_URL>/api/auth/callback/azure-ad`. Set the three `AUTH_MICROSOFT_*` variables. Optional auto-join domains are in Admin → Settings |
| **Development sign-in** | Local only | `DEV_AUTH_ENABLED=true`. The provider is registered only when `NODE_ENV !== 'production'`, so it cannot be enabled in a production build |

Password sign-in details:

* Generate the hash with `node scripts/hash-password.mjs` (scrypt). It generates a strong password, or hashes one you pass (min. 12 characters). Use `--out <private file>` so the password is not shown in the terminal. Store only the hash in the hosting settings.
* To rotate the password: generate a new hash, replace `ADMIN_PASSWORD_HASH` in the hosting settings, then redeploy or restart.
* The login form posts its values only via next-auth's CSRF-protected endpoint, never in the URL.
* Sessions are 8-hour JWTs, signed with `AUTH_SECRET`.

The actual administrator e-mail and password are **not** in this repository. They are in the private access file handed over separately.

## 18. Admin dashboard instructions

| Section | What it does | Role |
|---|---|---|
| Dashboard | Recent publications, activity, quick links | All |
| Publications | Library (grid/list, filters, search). Wizard: **Upload PDF → Details → Processing → Preview & publish**. Detail page: edit details, Replace PDF (new version, same URL), Restore an old version, QR code, copy link, analytics, archive, permanent delete (type `DELETE` to confirm) | Viewer: read. Editor: create/edit/replace/publish/archive. Admin: restore, delete |
| Podcasts / Social Media | Create, edit, publish/unpublish, archive and delete entries with thumbnail/image (PNG, JPEG or WebP; SVG is rejected) | Editor (delete: Admin) |
| Collections | Magazine series used as filters and grouping | Editor |
| Activity | Audit log of every change | Admin |
| Users & Access | Add members by e-mail, change role, remove. The last Admin cannot be removed or demoted | Admin |
| Settings | Workspace name, logo (≤ 2 MB), colours, defaults (download, directory listing, analytics), SSO auto-join domains | Admin |

Manual end-to-end checklist after every release:

* sign in and out
* upload a test PDF as a **Draft**, preview it, publish it and open the public link
* replace the PDF, restore v1, then delete the test publication
* open `/`, `/publications`, `/podcasts`, `/social-media` and a project page on a phone

## 19. PDF storage and upload configuration

* **Accepted files:**
  * PDF only, with server-side validation: magic bytes, PDF.js parsing, page count and page sizes.
  * Up to `MAX_UPLOAD_MB` (default 200).
  * One PDF page per publication page.
* **Storage layout (keys, `src/lib/storage/index.ts`):**
  * `<workspaceId>/publications/<publicationId>/versions/<n>/original.pdf` and `cover.jpg`
  * `<workspaceId>/uploads/<uploadId>/…` for unfinished wizard uploads
  * `incoming/<uuid>.pdf` for direct browser → Blob uploads, which expire after 1 day
  * `<workspaceId>/branding/logo-<id>.<ext>` for the logo
  * `<workspaceId>/podcasts/<id>/thumbnail-<id>.webp` and the social-post images
* **Drivers (`STORAGE_PROVIDER`):**
  * `local`: files in `STORAGE_LOCAL_DIR`
  * `vercel-blob`: private store, needs `BLOB_READ_WRITE_TOKEN`
  * `s3`
  * `azure`
* **Serving:**
  * The viewer loads PDFs via range requests, as `application/vnd.bamx.publication-data`. This stops download managers hijacking the stream.
  * The public download button and endpoint exist only when *Allow public PDF download* is on.
  * A determined user can still save a PDF the browser renders. See section 25.
* **Image quality:** renders and the logo are served by `next/image` at quality 85 (`src/content/images.ts`). The originals in `public/marketing/` are untouched.

## 20. Backup and restoration instructions

| Task | Command |
|---|---|
| Database backup (all tables, one consistent snapshot) | `BACKUP_DATABASE_URL="<url>" node scripts/db-backup.mjs <label>` → `backups/<label>-<timestamp>/` |
| File backup (Vercel Blob) | `BLOB_READ_WRITE_TOKEN="<token>" node scripts/blob-backup.mjs backups/<folder>` |
| Restore records (insert-only) | `RESTORE_DATABASE_URL="<url>" node scripts/db-restore.mjs backups/<folder> [--dry-run]` |
| Restore files | `scripts/storage-import.ts` (any driver) or `scripts/storage-to-blob.mjs` (Blob) |
| Verify | `node scripts/db-compare.mjs "<a>" "<b>"`, `storage-import.ts --verify` |

* Back up the database and files together, before every migration and on a schedule.
* `backups/` contains personal data (users, activity) and is excluded from Git and deployments. Store copies in a private, access-controlled location.
* Prisma Postgres also keeps provider-side backups (Prisma Console).
* For a code rollback on Vercel, use Instant Rollback (section 22). It does not touch data.

## 21. GitHub repository information

| Item | Value |
|---|---|
| Repository | Private repository **`bamx-marketing-hub`**. Its owner is the BAMX organisation or account confirmed by BAMX (see the delivery notes for the final URL) |
| Description | BAMX Marketing Hub — Digital Publications, Podcasts, Social Media & Content Management Platform |
| Branches | `main` = production (what Vercel deploys to the live site); `develop` = integration branch (Vercel Preview deployments) |
| Workflow | Feature branch from `develop` → pull request into `develop` (Preview URL, test) → pull request `develop` → `main` (release) |
| Protection (recommended) | Protect `main`: pull requests only, no force-push, no deletion |
| Never committed | `.env*` (except `.env.example`), `.vercel`, `storage`, `backups`, `.dev-db`, `imports`, `*-PRIVATE.*`, logs, `node_modules`, `.next` |

Before every push, run `npm run typecheck && npm run lint && npm run build`, and check `git status` for unexpected files.

## 22. Vercel project information

| Item | Value |
|---|---|
| Team / scope | `imabzis-projects` |
| Project | **`bamx-marketing-hub`** (project ID `prj_6OLA8N9uvuYRhrAIusGNx3IHWzmH`). Never create a second project for this app |
| Production URLs | https://bamx-marketing-hub.vercel.app (and later https://marketing.bamx.ae) |
| Framework / region | Next.js, functions in `fra1` (`vercel.json`), Node 26.x |
| Storage | Prisma Postgres `bamx-marketing-hub-db`, private Blob store `bamx-marketing-hub-files` (both fra1) |
| Preview protection | Vercel Authentication (team members only) |
| Important | **Preview deployments use the production database and Blob store** (shared environment variables). Test on previews with Draft items only, and delete them afterwards |

Releasing with Git (once the repository is connected to the project):

* Push or merge to `develop` (or any branch): Vercel builds a protected **Preview** deployment. Test it.
* Merge `develop` into `main`: Vercel builds the **Production** deployment.
* **Recommended safety setting:** Project → Settings → Environments → Production → turn **off** *Auto-assign Custom Production Domains*.
  * Each `main` build then becomes a *staged* production deployment that you check and then **Promote** (Deployments → Promote, or `vercel promote <url>`).
  * The live URLs switch only after you promote.

Rollback:

* Deployments → choose the last good production deployment → **Instant Rollback**, or `vercel rollback <url>`.
* It takes seconds, and data is not affected.

Deploying without Git (CLI):

* `vercel deploy --environment preview` for a preview. Always pass the flag: without Git, a bare `vercel deploy` targets production.
* `vercel deploy --prod` for production.

## 23. Troubleshooting guide

| Symptom | Cause / fix |
|---|---|
| `Invalid ADMIN_PASSWORD_HASH` warning, or the password never works locally | The `$` in the hash was not escaped in `.env`. Use the `\$` form printed by `scripts/hash-password.mjs` (section 8) |
| Password form missing on `/login` | `ADMIN_LOGIN_EMAIL` or `ADMIN_PASSWORD_HASH` not set, or the hash is malformed |
| "That account could not be signed in" | Wrong password, the e-mail is not `ADMIN_LOGIN_EMAIL`, or the e-mail is not a workspace member |
| `/api/health` returns 503 | Database unreachable: check `DATABASE_URL`/`DATABASE_URL_POOLED`, network and SSL (`sslmode=require`) |
| Prisma error about encoding | The database is not UTF8. Create it with UTF8 |
| Upload fails on Vercel at ~4.5 MB | Direct Blob upload not working: check `BLOB_READ_WRITE_TOKEN` and `STORAGE_PROVIDER=vercel-blob` |
| Upload fails self-hosted (413) | Raise the reverse-proxy body limit to match `MAX_UPLOAD_MB` |
| Viewer spins or shows the whole PDF downloading | A download manager or proxy is altering responses, or the `Content-Range`/range headers are stripped by a proxy |
| Images served as original JPEG/PNG (not WebP) in standalone | `sharp` binaries missing from the standalone output. Keep the `@img` entry in `outputFileTracingIncludes` and rebuild on the target OS |
| Standalone server cannot find uploaded files | `STORAGE_LOCAL_DIR` is relative. Make it absolute |
| `npm run db:dev` fails: port in use | Another PostgreSQL is on 54329. Set `DEV_DB_PORT`, or stop the other instance |
| `next start` warning about standalone | Expected: use `node .next/standalone/server.js` (section 14) |
| Folder cannot be renamed/moved on Windows | A terminal or process (e.g. `npm run db:dev`) still has the folder as its working directory. Stop it first |

## 24. Security considerations

* **Secrets.** They live only in the hosting provider's environment settings and in private local files. They are never in Git, `.env.example`, documentation or delivery packages. Rotate `AUTH_SECRET` or the admin password if they ever leak.
* **Authorisation.**
  * Every API route checks permissions on the server.
  * The roles are Admin, Editor and Viewer (`src/lib/permissions.ts`).
  * The last Admin cannot be removed or demoted.
* **Development sign-in** cannot be enabled in production.
* **Passwords.**
  * Only a scrypt hash is stored.
  * The login form sends credentials by POST only; it was fixed during the handover so an early submit never puts them in the URL.
* **Uploads.**
  * PDFs are validated server-side.
  * Images are content-sniffed: PNG, JPEG and WebP only; SVG is rejected because it can contain scripts.
  * There are size limits: logo ≤ 2 MB, checked before reading the body.
  * Storage keys are server-generated, with path-traversal guards.
* **Private files.** Nothing is publicly listable. PDFs are streamed through permission checks. Drafts are never served publicly.
* **HTTP headers.** HSTS (2 years), `X-Content-Type-Options`, `X-Frame-Options`/frame-ancestors, `Referrer-Policy` and `Permissions-Policy` are set. `X-Powered-By` is disabled.
* **Privacy.** Analytics is first-party and can be switched off in Settings. `backups/` contains personal data and must be stored privately.
* **Preview deployments** share production data. Keep them protected with Vercel Authentication.

## 25. Known limitations

* **No automated unit or integration tests.** Releases rely on type-check, lint, build and the manual checklist (section 18). Adding Playwright end-to-end tests is recommended.
* **Shared preview data.** Preview and production share one database and Blob store. A separate preview database would isolate tests.
* **One password account.** Only one administrator can use password sign-in. Other staff need Microsoft Entra SSO (not yet configured).
* **Hobby plan.** The Vercel Hobby plan is not intended for commercial use (section 15).
* **PDF protection.** PDFs shown in the browser can be saved by a determined user. Serving pre-rendered page images would be needed for strict protection.
* **Dependency updates.** Minor updates are available (Next 16.5, pdfjs 6.5, lucide, AWS SDK). Major updates (Prisma 8, TypeScript 7) need a planned migration. `npm audit` reported 0 vulnerabilities at handover.
* **Placeholder content.** `src/content/homepagePlaceholders.ts` holds intentional template content. Disabled "Coming soon" podcast cards and social cards using BAMX project imagery are shown **only while nothing is published** in those sections, and disappear automatically once real items are published in the Admin.
