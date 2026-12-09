# BAMX Marketing Hub

One BAMX platform: the partner-facing **Marketing Hub** (project materials, as on marketing.bamx.ae), **Digital Publications** (public library + page-flip viewer) and the private **Admin** that manages them.

| Route | Who | What |
|---|---|---|
| `/` | public | Marketing Hub: Company Profile, project cards, **Digital Publications** carousel (latest published) |
| `/projects/[slug]` | public | Project downloads + film (old `#/project/slug` links redirect here) |
| `/publications` | public | Library: collection chips (from the database), year, search |
| `/publications/[slug]` | public | Flipbook viewer — stable URL owned by the publication record (`/p/[slug]` redirects here) |
| `/podcasts`, `/social-media` | public | Podcasts and social posts managed in the Admin |
| `/admin/**` | signed-in staff (administrator password or Microsoft SSO) | Dashboard, publications, wizard, versions, podcasts, social media, collections, activity, users & roles, settings |

Publishing in the Admin is all it takes: the public pages read published publications straight from the same database (`src/lib/publicPublications.ts`) — nothing is hard-coded. Project/material links live in **`src/content/marketingHub.ts`** (the file IT edits, like the old site's `config.js`).

**Production:** Vercel project `bamx-marketing-hub` → **https://bamx-marketing-hub.vercel.app** (Next.js on Vercel Functions in `fra1`, Prisma Postgres, private Vercel Blob). Deploying, environment variables, migrations, backups, domain and rollback: **[README-DEPLOYMENT.md](README-DEPLOYMENT.md)** (Part A).

**Developer handover (install, configure, build, deploy, maintain): [README-HANDOVER.md](README-HANDOVER.md).** Operations for IT: **[README-DEPLOYMENT.md](README-DEPLOYMENT.md)**. Architecture: **[docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)**, **[docs/MARKETING_HUB_PLAN.md](docs/MARKETING_HUB_PLAN.md)**.

## Local development

Requirements: Node.js 22.13+ (or 24). No Docker or PostgreSQL install needed.

```bash
npm ci                      # exact lockfile versions; also generates the Prisma client and copies PDF.js assets
cp .env.example .env        # then set AUTH_SECRET (any long random string)

npm run dev                 # THE command: starts the local PostgreSQL (or reuses a running one),
                            # waits until it answers, applies pending migrations, checks that the
                            # publications and their PDF/cover files exist, then runs Next.js on
                            # http://localhost:3000. Ctrl+C stops both cleanly.
```

**One-time setup on a new computer:** the local database and the PDF files come from the delivered backup (not from Git/ZIP). Either run once

```bash
npm run dev -- --restore "<path to the delivered backup folder>"
```

or put `DEV_DB_RESTORE_FROM="<path to the delivered backup folder>"` in `.env`; plain `npm run dev` then restores automatically while the local database is still empty. `npm run dev` never creates an empty database silently: without data it stops and explains this setup. A deliberately empty database: `npm run dev -- --init-empty`, then `npm run db:seed`. Details: README-HANDOVER.md §6.

Next.js alone (database running elsewhere): `npm run dev:web`.

Sign in at <http://localhost:3000/admin> with a development user (shown only when `DEV_AUTH_ENABLED=true` and never in production):

| User | Role |
|---|---|
| Ayub (`ayub@dev.bamx.local`) | Admin |
| Zahra (`zahra@dev.bamx.local`) | Editor |
| Read-only Viewer (`viewer@dev.bamx.local`) | Viewer |

Uploaded files go to `./storage` (private, git-ignored). Already have PostgreSQL? Point `DATABASE_URL` at it and skip `db:dev`. Local development never touches the production database or Blob store: production values live only in Vercel (pull them into `.vercel/.env.production.local` when a script needs them — never into `.env` / `.env.local`).

| Script | |
|---|---|
| `npm run dev` | **Local development:** PostgreSQL + Next.js in one command (`--port`, `--restore <backup>`, `--check`, `--keep-db`, `--init-empty`, `--skip-asset-check`). `npm run dev:all` is an alias |
| `npm run dev:web` | Next.js development server only (`next dev`); the database must already run |
| `npm run build` | Production build (production server: `node .next/standalone/server.js`, see README-HANDOVER §14; never starts a database) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm run db:dev` | Embedded local PostgreSQL only |
| `npm run db:verify` | Read-only check of the database and of every stored PDF/cover (size + SHA-256) |
| `npm run db:backup -- <label>` | Same as `node scripts/db-backup.mjs <label>` |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:migrate:dev -- --name x` | Create a migration after editing `prisma/schema.prisma` |
| `npm run db:seed` | Idempotent seed |
| `npm run db:studio` | Browse the database |
| `node scripts/db-backup.mjs [label]` | Consistent JSON backup of every table (+ local files) into `backups/` |
| `node scripts/db-restore.mjs <backup>` | Insert-only restore into a migrated database (`RESTORE_DATABASE_URL`) |
| `node scripts/db-compare.mjs <a> <b>` | Prove two databases hold identical data |
| `node scripts/blob-backup.mjs <backup>` / `storage-to-blob.mjs` | Back up / upload files from/to the private Blob store |
| `node scripts/hash-password.mjs` | Create `ADMIN_PASSWORD_HASH` for the administrator password sign-in |
| `npx tsx scripts/storage-import.ts <files dir> [--dry-run] [--verify <backup>]` | Copy backed-up files into the configured storage driver |

## How it works

| Topic | Where |
|---|---|
| Data model (workspace-owned publications, versions, collections, activity, analytics) | `prisma/schema.prisma` |
| Roles → permissions (used by UI **and** enforced by every API route) | `src/lib/permissions.ts`, `src/lib/session.ts` |
| Auth (Entra ID, administrator password, dev sign-in) | `src/lib/auth.ts`, `src/lib/password.ts` |
| Private storage (local / Vercel Blob / S3 / Azure) | `src/lib/storage/` |
| Direct browser → Blob uploads (Vercel's 4.5 MB body limit) | `src/app/api/uploads/blob/route.ts`, `uploadPdf()` in `src/lib/clientApi.ts` |
| Server-side PDF validation, page sizes, cover rendering | `src/lib/pdfInspect.ts`, `src/app/api/uploads/route.ts` |
| Flipbook engine (StPageFlip + PDF.js, on-demand page rendering) | `src/components/flipbook/` |
| Public website (home, projects, library) | `src/app/(public)/`, cards/carousel in `src/components/public/` |
| Public flipbook page | `src/app/(viewer)/publications/[slug]/` |
| Project & material content (IT-editable) | `src/content/marketingHub.ts`, images in `public/marketing/` |
| Admin | `src/app/admin/` (`(shell)` pages with navigation, `(viewer)` full-screen preview) |
| UI kit and design tokens | `src/components/ui/`, `src/app/globals.css` |

**How the viewer gets the PDF.** `FlipbookViewer` only knows a `PageSource`; `pdfPageSource.ts` builds one from a viewer data endpoint by fetching byte ranges through PDF.js' `PDFDataRangeTransport`:

| | Viewer data (ranges, never a download) | Explicit download (attachment) |
|---|---|---|
| Admin preview `/admin/publications/[id]/preview` | `/api/publications/[id]/pdf?version=n` (members, any status) | `/api/publications/[id]/file?kind=download` (Admin/Editor) |
| Public `/publications/[slug]` | `/api/public/p/[slug]/pdf` (published only, no login) | `/api/public/p/[slug]/file?kind=download` (only if allowed) |

Two details matter here and are deliberate: viewer data is sent as `application/vnd.bamx.publication-data` (download managers such as IDM hijack background `application/pdf` responses into file downloads, breaking the viewer), and the total size is read from `Content-Range` because Next.js strips `Content-Length` from route-handler responses (which would otherwise disable PDF.js range loading). Large PDFs therefore open after ~1 chunk instead of a full download.

**Stable URLs and versions.** `/publications/<slug>` resolves the publication record; it serves whichever `PublicationVersion` is current. *Replace PDF* adds a version, *Restore* re-activates an older one — the link never changes and old versions are never deleted automatically.

**Shared workspace.** Publications belong to the workspace, not to a user. Everyone who is a member sees the same library; `createdBy`/`updatedBy`/`uploadedBy` are kept for the record.

| Role | Can |
|---|---|
| Admin | Everything, incl. users, settings, version restore, restore from archive, permanent delete, activity log |
| Editor | Upload, edit, replace PDF, publish/unpublish, archive, collections, download originals |
| Viewer | Browse, preview, analytics — no changes |

**Download control.** *Allow public PDF download* shows/hides the public Download button and endpoint. Note: to render pages, the browser must fetch the PDF, so a technical user can still save it. The viewer only depends on the `PageSource` interface (`src/components/flipbook/pdfPageSource.ts`), so a future version can serve server-rendered page images and keep originals completely private.

## The original prototype

The Vite prototype this project grew from was removed from the source tree during the handover clean-up (it was never part of the build); a copy is kept in the pre-handover backup.
