# BAMX Marketing Hub — integration plan

## Reference: marketing.bamx.ae (studied 30 Nov 2026)

A small static, hash-routed app ("BAMX Partners Hub — Marketing Materials"):

| Element | Spec |
|---|---|
| Palette | ink `#222223`, navy `#142B33`, copper `#B98266`, paper `#F5F4F0`, lines `rgba(34,34,35,.14)` |
| Type | Geist 300–600 (UI), Libre Caslon Display 400 (headings) |
| Texture | 1.8 % SVG noise overlay; giant condensed "X" watermark behind hero/content |
| Header | 82 px, paper @90 % + blur, bottom hairline; logo 104 px left, `BAMX.AE ↗` right (12 px, .12em) |
| Home hero | copper eyebrow `PARTNERS HUB` (12 px, .24em) · serif H1 "Marketing materials" (44–72 px) · intro · navy "Company Profile" banner (copper ↓ disc, X watermark) · 3-col project grid (2 → 1 col) |
| Project card | white, square corners, soft navy shadow, 250 px image + index disc, serif name + copper uppercase location, round ↗ (navy on hover), lift 7 px |
| Project page | full-bleed hero image + navy gradient, `← ALL PROJECTS` ghost button, serif 64–128 px title · "Downloads" grid of 4 (PDF/FOLDER, navy on hover) · YouTube "Project video" · support e-mail |
| Footer | navy, `BAMX Developments` mark, address/phone/e-mail with copper icons, hairline, uppercase legal line |
| Analytics | GA4 `project_click` / `material_click` events |

## What stays
Admin (`/admin/**`), database/Prisma models, storage, versions, API routes, viewer PDF endpoints, analytics, `FlipbookViewer` + `PdfFlipbook` (only extended: back link, error back link).

## What is new
| Route | Content |
|---|---|
| `/` | Marketing Hub home (hero, Company Profile, projects) + **Digital Publications** carousel (latest published) |
| `/projects/[slug]` | Project page (replaces `#/project/slug`; old hash links redirect) |
| `/publications` | Public library: collections from DB as filters, year, search; responsive grid |
| `/publications/[slug]` | Existing flipbook viewer + "← All publications" |
| `/p/[slug]` | 308 → `/publications/[slug]` (existing links/QR codes keep working) |

## Data flow
Admin → PostgreSQL ← public pages. `src/lib/publicPublications.ts` is the only public read path:
`status = PUBLISHED AND currentVersionId IS NOT NULL AND listed = true` (direct URL also works when unlisted), sorted by `publicationDate ?? publishedAt`. Cards use the stored cover JPEG (`/api/public/p/[slug]/file?kind=cover`); the PDF is only loaded by the viewer (`/api/public/p/[slug]/pdf`). Project/material links live in `src/content/marketingHub.ts` (same "IT edits one file" model as the current site's `config.js`).
