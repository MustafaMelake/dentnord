# Go-live: moving to https://dentnord.dk

Everything that changes when the site moves from `https://mostafa-dentnord-39rs.vercel.app` (the
client's Vercel project) to
`https://dentnord.dk`. Work through it top to bottom. Items marked **rebuild** take effect only after a
new deployment, because they are read at build time.

## 1. Domain (Vercel + DNS)

- [ ] Vercel → Project → Settings → Domains: add `dentnord.dk` and `www.dentnord.dk`.
- [ ] Make `dentnord.dk` the primary domain and redirect `www.dentnord.dk` → `dentnord.dk` (308).
- [ ] Set the DNS records Vercel shows (A for the apex, CNAME for `www`) at the DNS host. Wait until
      both show "Valid configuration" and the certificate is issued.
- [ ] Keep `mostafa-dentnord-39rs.vercel.app` working for previews. Optionally redirect it to `dentnord.dk` too.

## 2. Vercel environment variables (Production)

| Variable               | New value                                             | Notes                                                                                                 |
| ---------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`      | `https://dentnord.dk`                                 | Auth endpoints, links in auth emails, secure cookies.                                                 |
| `NEXT_PUBLIC_SITE_URL` | `https://dentnord.dk`                                 | **rebuild**: inlined into the browser bundle; also the sitemap, robots.txt, OG URLs and CSP upgrades. |
| `R2_MEDIA_PUBLIC_URL`  | e.g. `https://media.dentnord.dk` (see 4)              | **rebuild**: allowed for next/image and in the CSP `img-src`.                                         |
| `EMAIL_FROM`           | `Dentnord <noreply@dentnord.dk>`                      | Only after the domain is verified in Resend (see 5).                                                  |
| `CRON_SECRET`          | 32+ random characters                                 | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. See 6.                    |
| `EMAIL_VERIFICATION`   | `on`                                                  | Only after Resend sends from the domain (see 5).                                                      |
| `CSP_REPORT_ONLY`      | unset (enforced). `1` only for a trial deploy (see 7) | **rebuild**                                                                                           |

Vercel applies changed variables only to new deployments: redeploy after editing them.

### Trusted origins (www included)

Better Auth accepts requests from `NEXT_PUBLIC_SITE_URL` **and its www / apex twin**
(`src/lib/site-url.ts`): with `https://dentnord.dk` both `https://dentnord.dk` and
`https://www.dentnord.dk` are trusted. Nothing to configure. Check after the switch that logging in
works on both hosts (the `www` one redirects first).

### Preview environment (Dependabot and branch deployments)

> **The client's Vercel project needs these Preview variables set** for its pull request previews,
> including Dependabot's (weekly, at most 3 open PRs, `.github/dependabot.yml`), to build. Without them
> every Dependabot PR shows a failed Vercel check.

Vercel builds every pushed branch and every Dependabot pull request as a **Preview** deployment, with
the variables of the _Preview_ environment, not Production's. `src/env.ts` validates the environment
at build time, so a Preview environment missing a required variable fails the build with
`Invalid environment variables: <NAME>` (Dependabot's previews failed this way on
`NEXT_PUBLIC_SITE_URL`). Fix it in Vercel → Project → Settings → Environment Variables, environment
**Preview**, then redeploy the preview:

| Variable                                  | Preview value                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_URL` | the same URL for both, e.g. the project's `https://<project>.vercel.app` URL                               |
| `DATABASE_URL`                            | pooled URL of a non-production branch in the **client's** Neon project. **Never production's**             |
| `BETTER_AUTH_SECRET`                      | its own 32+ character value, not Production's                                                              |
| `EMAIL_FROM`, `ADMIN_EMAIL`               | same as Production                                                                                         |
| `R2_*`, `RESEND_API_KEY`, `CRON_SECRET`   | leave unset: uploads show "not configured", emails go to the log, and the cron job only runs on Production |

The first five rows are the variables `src/env.ts` requires (no default, not optional). Previews run
real server code with these credentials, including Dependabot's dependency bumps: that's why they must
point at a non-production branch and never get production's database, R2 keys (patient case files) or secrets. Check that
no variable added "for all environments" put a production value into Preview.

A preview is a build check and a place to click through public pages. Logging in on a preview's own
URL is refused unless its host is `NEXT_PUBLIC_SITE_URL` (Better Auth's trusted origin): test
portal and admin flows locally (`pnpm test:e2e`) instead.

Why the validation isn't relaxed for previews instead:

- Skipping it (`SKIP_ENV_VALIDATION`) only moves the error to runtime: `NEXT_PUBLIC_SITE_URL` is read
  at build time (browser bundle, CSP, sitemap, metadata) and would be `undefined` in emails, links and
  auth.
- Defaulting the URLs to Vercel's per-deployment URL when `VERCEL_ENV=preview` would make
  `NEXT_PUBLIC_SITE_URL` pass, but previews still need `DATABASE_URL` and `BETTER_AUTH_SECRET` from
  Vercel, so the setup above is needed anyway. It would also add a code path that only runs on Vercel
  (untestable locally or in E2E), and a preview that builds without any setup is exactly the one that
  might be using a production `DATABASE_URL` nobody checked.

So validation stays strict in every environment and Preview gets its own values. `SKIP_ENV_VALIDATION=1`
is only for jobs that never run the app (e.g. a CI lint/typecheck job).

## 3. R2 CORS (both buckets)

Cloudflare → R2 → bucket → Settings → CORS policy. Replace the origins and keep the rest of the current
rule (the JSON below is what the app needs at minimum: `PUT` for uploads, `GET` for the 3D viewer, the
`ETag` header exposed for multipart uploads). Remove
`http://localhost:3000` from the production buckets if it is there (local development has its own
`dev/` prefix, but the same buckets: keep localhost only if you still develop against them).

**`dentnord-cases`** (private; multipart part uploads + the 3D viewer's signed GETs):

```json
[
  {
    "AllowedOrigins": ["https://dentnord.dk", "https://www.dentnord.dk"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

**`dentnord-media`** (public; the admin's image and service-video uploads are presigned PUTs
that send only `Content-Type`; the site plays videos from the public URL):

```json
[
  {
    "AllowedOrigins": ["https://dentnord.dk", "https://www.dentnord.dk"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

- [ ] Test: upload a case file in the portal, open a plan in the 3D viewer, upload an image and a
      service video in the admin, and play the video on /services.

## 4. Public media URL (optional custom domain)

The media bucket is served from its `r2.dev` URL today. `r2.dev` is rate-limited and meant for
development, not production traffic, which matters once service videos are served from it. For a
stable, branded URL with Cloudflare's caching:

- [ ] Cloudflare → R2 → `dentnord-media` → Settings → Custom Domains: connect `media.dentnord.dk`
      (the DNS zone must be on Cloudflare for this).
- [ ] Set `R2_MEDIA_PUBLIC_URL=https://media.dentnord.dk` in Vercel and **rebuild**.
- [ ] Rewrite the stored image URLs (each `media_asset` row keeps the absolute URL it was uploaded
      under), on the client's production database (connection string from the client):

  ```sql
  UPDATE "media_asset" SET "url" = 'https://media.dentnord.dk/' || "key";
  ```

  Service videos need no rewrite: their URL is built from `R2_MEDIA_PUBLIC_URL` when the page renders.

- [ ] Only then disable the bucket's `r2.dev` access.

## 5. Email (Resend)

**Why reset emails don't reach dentists before this step.** Resend only delivers to anyone once the
sender's domain is verified. Until then, a key can send only from Resend's test sender
(`onboarding@resend.dev`) and only **to the email address of the Resend account owner**; any other
recipient, or a sender address on an unverified domain, is refused with a 403. The site doesn't show
that error: `sendEmail` (`src/lib/email.ts`) only logs `[email] send failed` in the Vercel logs, and
"Forgot password" always answers "check your email" (Better Auth doesn't reveal which addresses
exist). So the dentist sees success and gets nothing. Until this step is done, the admin can send a
reset link by hand: `/admin/dentists/[id]` → **Password reset** → "Create password-reset link" (1 hour,
one use, audit-logged).

The free Resend plan is enough (3,000 emails a month, 100 a day, one domain).

### 5a. Add the domain in Resend

- [ ] Sign in to the client's Resend account → **Domains** → **Add domain**.
- [ ] Domain: `dentnord.dk`. Region: **Ireland (eu-west-1)**, so emails are sent from the EU. Add.
- [ ] Resend lists the DNS records to create (keep the page open). With the EU region they look like
      this; **copy the values from Resend**, the DKIM key is unique to the account:

      | Type | Name                 | Value                                         | Priority |
      | ---- | -------------------- | --------------------------------------------- | -------- |
      | TXT  | `resend._domainkey`  | `p=MIGfMA0GCSq…` (DKIM key from Resend)       |          |
      | MX   | `send`               | `feedback-smtp.eu-west-1.amazonses.com`       | 10       |
      | TXT  | `send`               | `v=spf1 include:amazonses.com ~all`           |          |
      | TXT  | `_dmarc` (optional)  | `v=DMARC1; p=none; rua=mailto:<admin email>`  |          |

      The MX and SPF records are on the `send` subdomain (the bounce address), so they don't touch the
      domain's own mail (`@dentnord.dk` inboxes keep working).

### 5b. Create the records in Cloudflare DNS

Resend's **Auto configure** button can create them in Cloudflare after you sign in there. By hand:

- [ ] Cloudflare → the `dentnord.dk` zone → **DNS** → **Records** → **Add record**, once per row:
  - **DKIM:** Type `TXT`, Name `resend._domainkey`, Content = the `p=…` value from Resend (paste it
    whole, without quotes), TTL Auto. Save.
  - **Bounce MX:** Type `MX`, Name `send`, Mail server `feedback-smtp.eu-west-1.amazonses.com`,
    Priority `10`, TTL Auto. Save.
  - **SPF:** Type `TXT`, Name `send`, Content `v=spf1 include:amazonses.com ~all`, TTL Auto. Save.
  - **DMARC** (only if the zone has no `_dmarc` record yet; never add a second one): Type `TXT`, Name
    `_dmarc`, Content `v=DMARC1; p=none; rua=mailto:<admin email>`. Tighten to `p=quarantine` after a
    few weeks of clean reports.
- [ ] Cloudflare adds the zone name itself: type `send`, not `send.dentnord.dk`. TXT and MX records
      can't be proxied, so there's no orange cloud to switch off.
- [ ] Back in Resend → Domains → `dentnord.dk` → **Verify DNS records**. Usually verified within
      minutes (up to a few hours). Wait for **Verified** on every row.

### 5c. Key and sender in Vercel

- [ ] Resend → **API Keys** → **Create API key**: name `dentnord-production`, permission **Sending
      access**, domain `dentnord.dk`. Copy it (shown once; it starts with `re_`).
- [ ] Vercel → Project → Settings → Environment Variables (Production): `RESEND_API_KEY` = the key,
      `EMAIL_FROM` = `Dentnord <noreply@dentnord.dk>`. Redeploy.

### 5d. Check, then turn on verification

- [ ] On `https://dentnord.dk/da/forgot-password`, request a reset for a dentist test account whose
      address is **not** the Resend account owner's (that is what failed before). The email arrives
      (check spam too), its link opens `https://dentnord.dk/da/reset-password?token=…`, and the new
      password works for logging in. Resend → **Emails** shows each message as Delivered; the Vercel
      logs show no `[email] send failed`.
- [ ] Then turn on email verification: `EMAIL_VERIFICATION=on`, redeploy. New dentists confirm their
      address (24-hour link) before they can log in. **Existing accounts** whose email was never
      confirmed are asked to confirm at their next login (a new link is sent when they enter the right
      password). The admin was seeded as confirmed.

## 6. Storage cleanup cron

`vercel.json` runs `GET /api/cron/storage-cleanup` daily at 02:30 UTC (production deployments only):
uploads stuck for 24 h are aborted, drafts without activity for 60 days are deleted with their files.

- [ ] `CRON_SECRET` is set in Production (without it the route answers 503 and does nothing).
- [ ] Vercel → Project → Settings → Cron Jobs shows the job; after the first night, its log line reads
      `[storage-cleanup] {"uploadsExpired":…,"draftsDeleted":…,"bytesFreed":"…","failures":0}`.
- [ ] Manual run: `curl -H "Authorization: Bearer $CRON_SECRET" https://dentnord.dk/api/cron/storage-cleanup`

## 7. Security headers

All responses carry a Content-Security-Policy, `X-Frame-Options: DENY`, HSTS (2 years,
`includeSubDomains`), `nosniff`, `Referrer-Policy` and `Permissions-Policy` (`src/lib/security-headers.ts`).

- [ ] **HSTS `includeSubDomains`**: once a browser has seen `dentnord.dk`, it will only use HTTPS for
      every `*.dentnord.dk` host for two years. Make sure no subdomain needs plain HTTP. (No `preload`
      is sent; add it only as a deliberate, hard-to-undo decision.)
- [ ] Optional trial: deploy once with `CSP_REPORT_ONLY=1`, click through the site (portal uploads,
      3D viewer, admin image upload) with the browser console open, then remove it and redeploy. The
      E2E suite already fails on any CSP violation.
- [ ] Check the headers:

  ```bash
  curl -sI https://dentnord.dk/da | grep -iE "content-security|x-frame|strict-transport|x-content-type|referrer-policy|permissions-policy|x-powered-by"
  ```

  The CSP's `connect-src` must name `https://dentnord-cases.<account>.eu.r2.cloudflarestorage.com`
  and the media bucket, `img-src` the media URL, and it must end with `upgrade-insecure-requests`.

## 8. Admin account

- [ ] Log in at `https://dentnord.dk/en/login`. The admin must set up two-factor authentication
      (authenticator app) before anything in `/admin` opens. Save the 10 backup codes in a password
      manager.
- [ ] Lost phone and backup codes: reset 2FA directly in the database (the client's Neon project → SQL editor, branch `production`),
      then log in with the password and set it up again:

  ```sql
  DELETE FROM "two_factor" WHERE "userId" = (SELECT "id" FROM "user" WHERE "email" = '<admin email>');
  UPDATE "user" SET "twoFactorEnabled" = false WHERE "email" = '<admin email>';
  DELETE FROM "session" WHERE "userId" = (SELECT "id" FROM "user" WHERE "email" = '<admin email>');
  ```

## 9. After the switch

- [ ] `pnpm check:css --url https://dentnord.dk/en https://dentnord.dk/da`
- [ ] `https://dentnord.dk/robots.txt` names `Sitemap: https://dentnord.dk/sitemap.xml`;
      the sitemap lists `https://dentnord.dk/da/…` and `…/en/…` with hreflang links.
- [ ] Google Search Console: add the `dentnord.dk` domain property and submit the sitemap.
- [ ] Share a page link in Slack / LinkedIn / mail: the Open Graph image and title appear.
- [ ] Register a test dentist (with `EMAIL_VERIFICATION=on`: confirm the email), approve them, submit
      a case with files, then delete the test dentist from `/admin/dentists/<id>` (GDPR erasure).
