@AGENTS.md

# Dentnord

B2B website for Dr. Hossam (Denmark), who designs and manufactures **surgical guides for dental
implants**. The audience is **dentists, not patients**.

1. **Marketing site** (`/[locale]/…`, premium look): Home, Services, Portfolio (cases), About, Contact,
   plus an interactive 3D surgical-guide model (React Three Fiber).
2. **Dentist portal** (`/[locale]/portal/…`): sign up (admin approval required), submit cases
   (CBCT/DICOM + intraoral scan STL/PLY + FDI implant sites, implant system, diameter, length,
   guide type, surgical kit), track status, approve the plan or request changes, message the lab.
3. **Admin dashboard** (`/admin/…`, English only): cases + statuses, dentist approvals, and editing of
   ALL catalogs/content (services, prices, guide types, implant systems, kits, portfolio, site settings).

## Stack

Next.js 16 (App Router, Turbopack, `cacheComponents`, `src/`) · React 19 · TypeScript (strict) ·
Tailwind CSS v4 + shadcn/ui (radix-nova, `cn` package) · lucide-react · gsap + @gsap/react · lenis ·
motion · three + @react-three/fiber + drei · next-intl 4 · Prisma 7 (`prisma-client` generator,
`@prisma/adapter-pg`) on PostgreSQL (Neon, Frankfurt) · Better Auth (email+password, Prisma adapter) ·
zod 4 + react-hook-form · Cloudflare R2 (EU jurisdiction) via @aws-sdk/client-s3 + presigner ·
Uppy (core/dashboard/aws-s3 multipart) · Resend + react-email · @tanstack/react-table ·
react-markdown (no raw HTML) · qrcode (2FA setup) · @t3-oss/env-nextjs · ESLint + Prettier (tailwind
plugin) · pnpm · @playwright/test (dev).

**Do not add dependencies outside this list without asking the user first.**

## Layout

```
src/app/[locale]/            root layout #1 (html lang from `next/root-params`)
  (marketing)/ (auth)/ (portal)/portal/
src/app/admin/               root layout #2 (English, no locale segment)
src/app/api/                 auth/[...all] (Better Auth), uploads/* (case-file multipart + downloads),
                             cron/storage-cleanup (Vercel Cron, vercel.json)
src/app/robots.ts, sitemap.ts, global-error.tsx; [locale]/error.tsx, admin/error.tsx
src/proxy.ts                 Next 16 "proxy" (formerly middleware): auth gate + next-intl routing
src/components/              ui/ (shadcn, generated) marketing/ portal/ admin/ three/ shared/
src/lib/                     db, auth*, r2 + storage (cases) + media-storage, email, price, validation/, utils
src/server/actions/          "use server" mutations
src/server/queries/          reads; session.ts = auth Data Access Layer (requireAdmin, requireApprovedDentist)
src/server/services/         business logic (case-number, upload-guard, …)
src/i18n/                    routing.ts, request.ts, navigation.ts
src/emails/                  react-email templates
src/env.ts                   typed env (t3). Import `env` from "@/env", never read process.env directly
src/generated/prisma/        generated Prisma client (gitignored; `pnpm db:generate`)
messages/{da,en}.json        all UI strings. en.json is the type source and holds the admin namespace
prisma/schema.prisma, seed.ts
```

## Rules

- **No hardcoded catalog data.** Services, prices, guide types, implant systems, kits, portfolio
  and site texts come from the DB and are editable in /admin. Translatable DB text is JSON
  `{ "da": "...", "en": "..." }`; read it with `localized(value, locale)` from `@/lib/utils`.
- **GDPR:** cases store a **patient code only, never a patient name**. No patient data in emails or logs.
  Case files live in the private EU R2 bucket and are reached **only via short-lived signed URLs**
  issued after an authorization check.
- **Uploads go directly from the browser to R2** (presigned PUT / S3 multipart via Uppy). File
  bytes never pass through Next.js. API routes only sign URLs and record `CaseFile` rows.
- **Mutations = Server Actions + zod.** Validate input, re-check the session/role server-side
  (`src/server/queries/session.ts`), then call `src/server/services/*`. Never trust client-sent
  role, dentistId or status.
- **Every user-facing string goes in `messages/*.json`** (da + en; admin strings only in en.json
  under `admin`). Use `Link`/`redirect`/`useRouter` from `@/i18n/navigation` inside `[locale]`.
- **Auth layering:** proxy = optimistic check (cookie cache). Layouts/pages/actions/routes must still
  call the session DAL (DB-backed). `role` and `dentistStatus` are `input: false`, so users can't set them.
- **Cache Components:** anything reading cookies/headers/session/searchParams must sit inside
  `<Suspense>`. Don't `await` session or params at a layout's top level.
- **Locale outside `[locale]`:** in Server Actions, Route Handlers and /admin, pass the locale
  explicitly (`getTranslations({ locale, namespace })`), because `next/root-params` isn't available there.
  (Without a root param, `i18n/request.ts` falls back to English, so shared server components that call
  `useTranslations` render in English under /admin.)
- Catalog rows referenced by cases are deactivated (`active = false`), not deleted.
- Case numbers come from `allocateCaseNumber(tx)` inside the create transaction (`DN-YYYY-NNNN`).
- `CaseFile.sizeBytes` is BigInt: convert it before passing to client components.
- **No invented facts** in copy. Stats, prices, names, reviews, photos come from the admin; anything
  not filled in is **hidden** on the public site, never shown as `[X]`. Render
  `<Missing field="…" />` in its place: an admin-only marker (see "Content management" below).
  Images go through `SiteImage` (next/image, or a decorative gradient while none is uploaded).
- Windows/PowerShell dev machine: keep scripts cross-platform.

## Design system

- **Tokens** (`src/app/globals.css` `@theme`): `canvas`, `surface`, `surface-2`, `ink`, `ink-muted`,
  `line`, `brand`, `brand-deep`, `brand-soft`, `brand-ice`. Use these in marketing UI. shadcn's
  semantic slots (`background`, `primary`, …) derive from them; shadcn `accent` is a **neutral grey**,
  not the brand. Radii: `rounded-card` (16px UI), `rounded-media` / `rounded-media-lg` (28/32px images),
  `rounded-full` pills. Type: `text-display-{sm…2xl}`, `text-lead`, `text-label`; `font-mono` for
  index labels. Width: `max-w-page` (1440) via `<Container>`. Fonts: Geist + Geist Mono (`src/lib/fonts.ts`).
- **`cn` from `@/lib/utils` only** (configured with our custom font sizes). shadcn's CLI writes
  `import { cn } from "cn"` into new components: change it to `@/lib/utils`.
- **Components:** `components/shared/` (Button/ButtonLink/ArrowCircle pills, Container, SectionLabel/
  SectionHeading, Chip, StatusBadge, PlaceholderImage, LocaleSwitcher) and `components/marketing/`
  (SiteHeader, SiteFooter, Logo, `home/*` sections). Portal/admin use shadcn `components/ui/*`.
- **Motion** (`components/motion/`, `motion/react`): Reveal/RevealItem, SplitText, FadeIn (CSS, for
  above the fold), ScrollWords, Parallax, Counter, MagneticButton, SmoothScroll (Lenis, in the
  marketing layout only). Springs, 0.4–0.8s, subtle. Every animated element gets `data-motion`, so
  `prefers-reduced-motion` and no-JS show the final state (globals.css + `<noscript>`).
- **Header over the home hero** is pure CSS (`data-over-hero` + the `over-hero:` variant). Don't use
  `usePathname` in layout-level client components: it suspends on routes with unknown params.
- **3D** (`components/three/`): always through `<GuideViewerLazy>` (dynamic, client-only, mounts in view,
  pauses off-screen, poster fallback). Real model: `public/models/guide.glb` (see README there);
  Draco decoders are self-hosted in `public/draco/`.
- **Marketing data** comes from cached queries (`server/queries/catalog.ts`, `content.ts`, `media.ts`,
  `site-settings.ts`, with `"use cache"` + `cacheTag(TAGS.…)` from `server/cache-tags.ts`). Admin Server
  Actions call `updateTag()` with the matching tag after every write (read-your-own-writes), so the
  public site updates on the next request without a deploy.

## Database (Neon)

- **Production = the client's own accounts.** The client's Neon project (Frankfurt, endpoint
  `ep-misty-union-b9f6syli`), the client's R2 buckets and the client's Vercel project at
  https://mostafa-dentnord-39rs.vercel.app (later https://dentnord.dk). Only Vercel's Production env vars
  point at it. **Its connection string is not on this machine**: the client (or Mustafa) supplies it for
  each run that needs it. Never take a production URL from the `neon` CLI here: the CLI is logged in to
  Mustafa's account, not the client's.
- **Local dev = Mustafa's project `dentnord-eu` (`small-river-39570877`)**, aws-eu-central-1 (Frankfurt),
  Postgres 18, branch **`dev`** (`.env`, `.neon` checked out to `dev`; policy in `neon.ts`). Dev work,
  seeds and E2E tests write here. Check before touching data: `NEON_BRANCH` in `.env` must say `dev`.
  The E2E helpers refuse `production`.
- small-river's **`production` branch is the OLD production**, no longer the live site; it will be deleted
  after the handover. Don't migrate, seed or debug it as if it were live.
  Don't use the older London project `aged-flower-65703337` either: it is outside the EU.
- **Reset `dev`** (drops all dev data, including test users):
  `neon branches reset dev --parent --project-id small-river-39570877`, then
  `pnpm exec prisma migrate deploy` and `pnpm db:seed` (both against `dev` via `.env`). The parent is the
  old production branch: once it is deleted, create a fresh `dev` with `neon branches create` instead
  (and update `.env`, the endpoint changes). A reset keeps the endpoint, so `.env` keeps working. `dev`
  was created with `neon branches create` (no TTL); don't recreate it with `neon checkout dev --create`,
  which applies `neon.ts`'s 7-day expiry.
- **Migrations:** create them locally with `pnpm db:migrate` (`prisma migrate dev`, against `dev` only).
  Apply them to the live site with **`prisma migrate deploy`, never `migrate dev`** (which can reset data
  and generate new migrations), on the **client's** production DB, before pushing code that needs them.

### Deploying a schema change

1. `pnpm db:migrate` on `dev`; commit the new `prisma/migrations/*` folder with the code.
2. Get the client's production **unpooled** URL (host `ep-misty-union-b9f6syli…`, no `-pooler`) from the
   client. Don't paste it into files, commits or logs.
3. Apply it to the client's production DB **first**:
   `DIRECT_URL="<client production unpooled URL>" pnpm exec prisma migrate deploy`
   (check the output names the `ep-misty-union-b9f6syli` host).
4. Only then push to `main`; the client's Vercel builds and deploys it.
5. After the deploy:
   `pnpm check:css --url https://mostafa-dentnord-39rs.vercel.app/en https://mostafa-dentnord-39rs.vercel.app/da`.

- `DATABASE_URL` = **pooled** (`-pooler`), used by the app through `@prisma/adapter-pg` (node-postgres,
  Node runtime everywhere). `DIRECT_URL` = **unpooled**, used only by the Prisma CLI via
  `prisma.config.ts` (Prisma 7 has no `directUrl` in schema.prisma). Never run migrations over the pooler.
- `neon deploy` / `neon env pull` rewrite `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `NEON_BRANCH` in
  `.env`. If credentials change, copy `DATABASE_URL_UNPOOLED` into `DIRECT_URL`.
- Connection strings go through `withVerifiedSsl()` (`src/lib/pg-url.ts`) to pin `sslmode=verify-full`.
- Schema changes: `pnpm db:migrate` (creates + applies a migration on `dev`). Test risky migrations on
  a throwaway branch first (`neon checkout <name> --create`, auto-expires after 7 days).

## Auth & accounts

- Better Auth, email + password. Sign-in / sign-up / password reset / change password run through the
  `/api/auth` endpoints (browser `authClient`), because Better Auth's **rate limiting only applies to HTTP
  requests**, not to `auth.api.*` calls from Server Actions. Rate-limit state lives in the `rate_limit`
  table (works across serverless instances); enabled in production builds only.
- Sign-up is validated server-side by `hooks.before` in `src/lib/auth.ts` with the same zod schema the form
  uses (`src/lib/validation/auth.ts`); `databaseHooks` force `DENTIST` + `PENDING`, stamp
  `termsAcceptedAt`, and refuse to create sessions for `REJECTED` dentists. `/update-user`,
  `/change-email` and `/delete-user` are disabled; profile edits go through `server/actions/account.ts`.
- Access: proxy (cookie cache, re-checks the DB before denying) → layout gate → every page/action via
  `server/queries/session.ts` (`requireAdmin`, `requireApprovedDentist`). An admin is an admin only with
  2FA on (`isVerifiedAdmin` in `lib/redirects.ts`): proxy, `requireAdmin`, the upload guard and the
  lifecycle actions all use it. Dentist data goes through
  `server/queries/dentist.ts` (`getDentistScope`, `ownCaseWhere`, `getOwnCase`): the dentist id always
  comes from the session.
- Admin decisions (`server/services/dentist-review.ts`): approve / reject (= disable when approved) /
  re-activate, in one transaction with an `AuditLog` row; rejecting deletes all the dentist's sessions.
- **2FA** (Better Auth `twoFactor` plugin, in `lib/auth-options.ts`: TOTP + 10 backup codes, both stored
  encrypted with `BETTER_AUTH_SECRET` in `two_factor`). **Mandatory for ADMIN**: without it the proxy,
  `requireAdmin` and the login send the admin to `/<locale>/two-factor` (setup: password → QR code +
  key → code → backup codes). Admins can't call `/two-factor/disable` (`hooks.before`). Turning 2FA on
  signs out every other session of that user (`hooks.after`: they were opened with the password alone).
  Optional for dentists (portal account page: set up, new backup codes, turn off). Login with 2FA:
  `signIn.email` returns `twoFactorRedirect`, the login form asks for the code (or a backup code); the
  session exists only after `/two-factor/verify-*`. Lost admin 2FA: reset in the DB (docs/go-live.md).
- **Admin reset link** (`server/services/password-reset-link.ts`, `/admin/dentists/[id]` → Password
  reset): runs Better Auth's own `requestPasswordReset` inside `resetLinkCapture`
  (`lib/reset-link-capture.ts`), so `sendResetPassword` hands the URL back instead of emailing it. Same
  token, 1-hour expiry and reset page as the email; shown once to the admin, never stored; rate-limited
  per admin and per dentist; `PASSWORD_RESET_LINK_CREATED` audit entry. Not for disabled dentists.
- **GDPR erasure** (`server/services/dentist-erasure.ts`, `/admin/dentists/[id]` → "Delete dentist and
  all data", `deleteDentist` in `server/actions/admin-dentists.ts`): the admin types the dentist's email
  (checked again on the server). Order: disable + delete sessions → every case's R2 objects (a failure
  stops here, rows intact, account stays disabled: run it again) → one transaction deleting the cases
  (files, sites, events, messages, plans and their email log rows cascade), other emails to them,
  contact-form messages from their address, pending tokens, their rate-limit rows, then the user
  (sessions, password, 2FA cascade), and `reason` / `dentistId` are stripped from earlier audit
  entries about them. One `DENTIST_DELETED` audit entry keeps only the admin, the deleted id and counts:
  no name, email, clinic or file names. Plan approvals are deleted too: check retention duties (bookkeeping,
  custom-made medical device documentation) before erasing a dentist with delivered cases.
- **Email verification** is behind `EMAIL_VERIFICATION=on|off` (default off; `lib/auth.ts`). On: sign-up
  sends a 24-hour link (`emails/verify-email.tsx`) back to `/<locale>/login?verified=1`, login is refused
  with `EMAIL_NOT_VERIFIED` until then and the form requests a fresh link. Off: no verification config
  at all. Turn on only once Resend sends from the real domain.
- The admin user is created **only** by the seed (`ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD`). No admin sign-up.
  The admin changes their password at `/admin/account` (account menu); the dentist form is shared
  (`components/auth/change-password-form.tsx`).
- The seed refuses (`prisma/seed-guard.ts`) to run on `production` unless `SEED_ADMIN_PASSWORD` is set
  and differs from the `.env` value, and refuses a `DATABASE_URL` that differs from `.env`'s unless
  `NEON_BRANCH` differs too. It compares with the `.env` **file**, because `pnpm db:seed` runs through
  Prisma's CLI, which has already loaded `.env` into the environment. Test guards through
  `pnpm db:seed`, not `tsx prisma/seed.ts`. Production seed (the client's DB, URL supplied by the client):
  `DATABASE_URL=<client prod pooled> NEON_BRANCH=production SEED_ADMIN_PASSWORD=<chosen> pnpm db:seed`.
- Local `.env` keeps `BETTER_AUTH_URL` / `NEXT_PUBLIC_SITE_URL` = `http://localhost:3000` (the trusted
  origin; an https apex also trusts its `www` twin, `lib/site-url.ts`); production values live in Vercel
  only. Moving to dentnord.dk: `docs/go-live.md`. `pnpm test:e2e` pins them to localhost regardless.
- Emails (`src/lib/email.ts`, templates in `src/emails/`, strings in `messages/*.json` → `emails`):
  sent via Resend when `RESEND_API_KEY` is a real key, otherwise logged to the console (links redacted in
  production builds). Always queued with `sendInBackground` (Next `after()`); a failed email never fails
  the action.

## Content management (admin)

- Pages: `/admin/services` (+ `[id]`, `new`), `/admin/catalog` (guide types, implant systems, kits),
  `/admin/portfolio` (+ `[id]`, `new`), `/admin/settings` (numbers, contact, doctor, testimonials,
  photos, accounts, legal), `/admin/pages/home|services|about|contact` (page texts), and the dashboard's
  **Content checklist** (`server/queries/content-checklist.ts`).
- **Home page copy** is the SiteSetting `page.home` (`homePageSchema`, `/admin/pages/home`), not
  messages: every section gets its texts as a `copy` prop (`components/marketing/home/home-copy.ts`);
  `{count}` / `{years}` / `{name}` are filled with `fillPlaceholders`. Only UI strings (aria labels,
  the portal mock screens, shared stat/fact labels) stay in `messages.home`. The row is created by
  `pnpm db:seed:pages` (insert-only, `prisma/page-starters.ts`): without it the home page shows no copy.
- Every admin mutation goes through `runAdminAction(schema, input, handler)`
  (`server/services/admin-action.ts`): `requireAdmin()` FIRST (so a direct POST of the action id by a
  non-admin never reaches validation or the DB), then the same zod schema as the form
  (`lib/validation/admin.ts`), then the handler, which writes an `AuditLog` row in the same transaction
  (`recordAudit`, before/after summary) and calls `updateTag`. List operations (reorder, publish/active,
  delete-or-archive) are shared in `server/services/content-admin.ts`.
- Admin forms: react-hook-form + `zodResolver(schema, undefined, { raw: true })` (the action re-parses
  the raw input), building blocks in `components/admin/form-kit.tsx` (bilingual fields with a
  missing-translation marker, kroner price input, mm chip input, save bar, unsaved-changes warning),
  `sortable-list.tsx` (motion Reorder, keyboard ↑/↓), `image-picker.tsx`. Don't pass functions from
  server pages to these client components; constants shared with server pages live in plain modules
  (e.g. `components/admin/tabs.ts`), since a `"use client"` module's exports are only references there.
- Prices: the admin types kroner ("1 250,00"); `lib/price.ts` parses/formats; the DB stores øre.
- Site settings are `SiteSetting` JSON rows (`stats`, `contact`, `doctor`, `accounts`, `legal`,
  `images`), normalised by the getters in `server/queries/site-settings.ts`.
- "Missing content" registry: `lib/content-fields.ts` (field → admin link; labels in
  `admin.content.fields`). Public pages render `<Missing field>` (server) / `<MissingMarker>` (client);
  it shows only when the `dn_admin` hint cookie is set (`lib/admin-hint.ts`, set by the proxy after a
  DB-checked admin visit to /admin, cleared on logout). It's not a security boundary: it only reveals
  which public fields are empty, and the static pages stay identical for everyone.
- Seeded catalog rows contain "EXAMPLE"/"EKSEMPEL" (`looksLikeExample`): flagged in the admin and
  counted by the checklist until edited.
- Testimonials: publishing needs consent (form, action and a DB `CHECK` constraint).
- **Storage** (`/admin/storage`, `server/queries/admin-storage.ts`, math in `lib/storage-usage.ts`):
  usage from the DB (COMPLETE `CaseFile` sizes, `MediaAsset` sizes, service video sizes; no bucket listing) against R2's
  10 GB free allowance, case files per dentist against the 50 GB cap (read-only), and the media
  library. "Used" = `findMediaUsages`: service images, portfolio images, and **any string in any
  SiteSetting JSON equal to the media id** (so a new image slot is covered automatically; add a label
  in `SETTING_IMAGE_SLOTS`). Only unused images can be deleted (`server/services/media-delete.ts`):
  row locked, usage re-checked, row deleted + `CONTENT_DELETED` audit (`targetType` "media"), R2
  object deleted last in the same transaction (a storage failure rolls back). Case files are never
  deleted here.
- **Media** (public images): R2 bucket `R2_MEDIA_BUCKET` (public read) served from
  `R2_MEDIA_PUBLIC_URL` (also allowed for next/image in `next.config.ts`, read at build time). Admin asks
  `createMediaUpload` for a presigned PUT (type + length signed; jpg/png/webp/avif ≤ 10 MB) → browser
  PUTs directly → `finalizeMediaUpload` HEADs the object, re-checks type/size against an HMAC upload
  token, and records a `MediaAsset` (alt text in da + en required). Without real R2 credentials or a
  public URL (`lib/r2.ts`, `lib/media-storage.ts`), the picker shows "Image uploads not configured".
  Case files stay in the private `R2_CASES_BUCKET` (`lib/storage.ts`).
- **Service videos** (one optional video per service + optional poster image, falling back to the
  service photo): columns on `Service` (`videoKey` unique, `videoContentType`, `videoSizeBytes`,
  `videoPosterId`), object in the media bucket at `[R2_KEY_PREFIX]services/<id|new>/video-<uuid>.<mp4|webm>`,
  public URL derived from `R2_MEDIA_PUBLIC_URL` when read. `createServiceVideoUpload` (admin) signs a
  single PUT (type + length; mp4/webm ≤ 200 MB, `lib/service-video.ts`) and an HMAC token bound to the
  service; the form holds `{ key, token }` and `saveService` → `resolveVideoChange`
  (`server/services/service-video.ts`) verifies token + HEAD before writing. Replaced/removed videos and
  a deleted service's video are deleted from R2 **after** the commit (best effort); the nightly cleanup
  deletes any object under `services/` no service references once it is 24 h old (tokens live 12 h).
  Public: `components/marketing/service-video.tsx` renders only the poster until play (no `<video>`
  element, zero video bytes), then `<video controls playsInline preload="metadata">`. CSP `media-src`
  allows the media URL (+ `blob:` for the admin preview).

## Cases & uploads

- Wizard: `components/cases/wizard/*` (`case-wizard.tsx` orchestrates; autosave through a save queue;
  the DRAFT is created on the first save, URL `/portal/cases/<id>/edit?step=N`). Server side:
  `server/actions/cases.ts` → `server/services/cases.ts` (own DRAFT only; `checkDraftComplete`
  re-validates everything at submit).
- **Status changes: only `server/services/case-workflow.ts` (`runTransition`) writes `Case.status`.**
  The rules (who, from, to, required input, preconditions) live in `lib/case-workflow-rules.ts`, shared
  with the UI (the admin panel shows only `allowedTransitions`) and covered by a full-matrix unit test.
  Every transition locks the row, rejects stale requests (the client sends the status it saw →
  "stale"), checks role / state / input / preconditions, applies its effects (case number, tracking,
  plan decision) and writes a `CaseEvent`, in one transaction. Add a transition by editing the rules,
  the effects switch, the unit test's expected matrix, and `case-notifications.ts` if it emails.
- **Plans** (`CasePlan`, `server/services/case-plans.ts`): one unsent version at a time (IN_PLANNING /
  CHANGES_REQUESTED), files attached via `planId`, sent by the `sendPlan` transition. The dentist only
  ever sees sent versions (queries, downloads, history) and decides once on the latest
  (`checkPlanDecision`); the approval stores the exact statement shown, in the dentist's language. A DB
  trigger (`case_plan_guard`) makes decided plans immutable.
- **Upload permissions** (`lib/upload-permissions.ts`): dentist files only in DRAFT / NEEDS_FILES (on a
  submitted case only unfinished uploads can be cancelled); lab files (PLAN_REPORT / PLAN_3D /
  GUIDE_STL) only into an unsent plan in IN_PLANNING / CHANGES_REQUESTED. Re-checked on every upload
  call. Both sides use `components/cases/upload-slot.tsx` + `use-case-uploads.ts` (optional `planId`).
- **Messages** (`server/services/case-messages.ts`): case thread + admin-only internal notes (dentist
  queries hard-code `internal: false`; for them internal notes don't exist). Plain text ≤ 5,000
  (`lib/validation/messages.ts`), rendered with `whitespace-pre-wrap`, never as HTML/markdown;
  edit/delete for 5 minutes; per-user rate limit; unread = `readAt` null from the other side.
- **Emails** (`server/services/case-notifications.ts`, template `emails/case-update.tsx`): case number,
  tracking and a link only, never free text or the patient code. Every email is recorded in `EmailLog`
  (also the 10-minute message throttle and what E2E asserts).
- **Case pages**: `server/queries/case-page.ts` builds everything per actor; the 3D viewer
  (`components/cases/viewer/`) fetches files through `/api/uploads/files/[id]/view` (5-minute signed GET),
  so the cases bucket's CORS must allow `GET` from the site's origin.
- **Every case file is a multipart upload** (`use-case-uploads.ts`, one Uppy instance per wizard so step
  changes never abort uploads). `POST /api/uploads/multipart` registers it: the server checks kind /
  extension / size (`lib/case-files.ts`), builds the key, creates the multipart upload in R2 and the
  `CaseFile` row (UPLOADING), and returns **our file id** (R2's upload id never leaves the server). Uppy
  gets `s3Multipart = { uploadId: <file id>, key }`; its `signRequest` maps part PUTs to
  `GET …/[id]/[part]` (15-min URL with the part's exact `Content-Length` signed in, fixed 16 MiB parts, so
  R2 enforces the declared size) and list / complete / abort to our routes, which talk to R2 themselves.
  Complete = list parts server-side, complete, HEAD, size check → COMPLETE + `CaseEvent`, else delete
  the object and mark it FAILED. So uploads need only `PUT` + exposed `ETag` in the bucket's CORS
  (the 3D viewer adds `GET`). Those three
  routes answer like S3, errors included (`<Error><Code>…`): Vercel strips `x-amz-*` response
  headers, so the error code must be in the body.
- Route order: `requireUploadUser` (DB session: APPROVED dentist or admin) → per-user rate limit
  (`server/services/rate-limit.ts`, `rate_limit` table) → zod → service (`server/services/case-uploads.ts`:
  scope (own case / no drafts for the admin) → 404, then the permission matrix → 403). Downloads:
  `/api/uploads/files/[id]/download` → 303 to a 5-minute signed GET (owner, or admin for non-drafts; a
  plan's files only once sent, for the dentist).
- **Storage limits** (`STORAGE_LIMITS` in `lib/storage-limits.ts`): a dentist's own uploads (complete +
  uploading) ≤ 50 GiB, checked in `registerUpload` under a per-dentist advisory lock (→ 413
  `storageQuota`); ≤ 10 open drafts, checked in `createDraft` (same kind of lock; the new-case page shows
  a notice at the limit). Lab files don't count.
- **Storage cleanup** (`lib/storage-cleanup.ts` orchestration, `server/services/storage-cleanup.ts`
  Prisma + R2): `GET /api/cron/storage-cleanup`, daily via `vercel.json`, only with
  `Authorization: Bearer <CRON_SECRET>` (unset secret = 503, job off). Uploads unfinished 24 h after
  registration → multipart aborted, file FAILED + `FILE_FAILED` event (actorId null). Drafts without
  activity for 60 days (no edit, file or event by a person) → R2 objects, then the row, + `DRAFT_EXPIRED`
  audit entry. Service videos no service references, older than 24 h → deleted from the media bucket.
  R2 first; every write re-checks the row is still stale. At most 100 of each per run.
- `R2_KEY_PREFIX` (default empty) prefixes every case key; E2E runs use `test/` and the teardown deletes
  everything under it (`tests/e2e/support/db-cli.ts`). E2E contexts add `x-forwarded-for` only to
  localhost requests: on R2 requests it would fail CORS.

## Security headers

`next.config.ts` → `headers()` sends `src/lib/security-headers.ts` on every route (computed at **build**
time from env): CSP, `X-Frame-Options: DENY`, HSTS (2 y, includeSubDomains), `nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/mic/geolocation off);
`poweredByHeader: false`. The CSP has **no nonces** on purpose: nonces force every page to render per
request and would lose Cache Components' prerendered shells; Next inlines its RSC payload, so
`script-src` has `'unsafe-inline'` (plus `'wasm-unsafe-eval'` for Draco). `connect-src` allows only our
origin and the two R2 bucket hosts (`https://<bucket>.<account>.eu.r2.cloudflarestorage.com`), `img-src`
the media URL. Adding a third-party script, font, iframe or API means adding it there (E2E fails on any
violation). `CSP_REPORT_ONLY=1` at build time sends it as Report-Only. Preview deployments also allow
the Vercel toolbar.

## Commands

```
pnpm dev | build | start
pnpm lint | typecheck | format | format:check
pnpm db:generate | db:migrate | db:push | db:seed | db:studio
pnpm auth:generate     # after adding Better Auth plugins: merges auth tables into schema.prisma
pnpm check:css [--url <page>…]   # shipped CSS matches source (fonts, theme vars, every class); runs in `pnpm build`
pnpm test:unit         # node:test + tsx: zod schemas, redirects, CSP, storage limits + cleanup (tests/unit)
pnpm test:e2e          # Playwright vs a local production build on port 3000, DB = `dev` (tests/e2e)
E2E_SKIP_BUILD=1 pnpm test:e2e   # reuse the existing .next build
```

E2E tests create users with an `e2e-` email prefix and delete them (plus their audit rows and uploaded
media) after each run. Specs import `test`/`expect` from `tests/e2e/support/test.ts`, which fails a test on
any CSP violation in any of its browser contexts. Test admins get 2FA already set up (`createUser`,
`twoFactor: false` to skip); `login()` answers the code step with a TOTP from `support/totp.ts`. The
E2E server gets `CRON_SECRET` from `support/constants.ts`.
Each test context gets its own `x-forwarded-for`, so the rate limiter doesn't merge them (on Vercel the
edge sets that header, so clients can't spoof it).

`pnpm build` runs `prisma generate` itself: on Vercel a restored install cache skips `postinstall`, and the
client in `src/generated/` is gitignored. It needs no database URL. `pnpm build` also fails if the emitted CSS is stale or incomplete (`scripts/check-build-css.mjs`). Keep it in the
build script: Vercel runs `pnpm build`, so a bad build never replaces the live deployment. Turbopack's build
cache is off in `next.config.ts` for the same reason. After a deploy, run
`pnpm check:css --url https://mostafa-dentnord-39rs.vercel.app/en https://mostafa-dentnord-39rs.vercel.app/da`
against production (the client's Vercel; dentnord.dk once it moves).

Before finishing work: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test:unit && pnpm build`
(and `pnpm test:e2e` when touching auth, the portal or the admin).
