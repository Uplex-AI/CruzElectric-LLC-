# CruzElectric, LLC

Public website and office panel for CruzElectric, LLC of Manassas, Virginia. The site keeps the Artisan Home Services layout, section flow, and admin workflows, rebranded for CruzElectric. It is a Vite + React app on [Cloudflare Pages](https://developers.cloudflare.com/pages/), with `/api` handled by Pages Functions ([Hono](https://hono.dev) via `hono/cloudflare-pages`), content in [Neon Postgres](https://neon.tech), and mail through [Resend](https://resend.com).

The office is at 8516 Virginia Meadows Dr, Manassas, VA 20109. Phone `(202) 993-0367`. General mail `info@CruzElectricllc.com`. Estimating `bids@CruzElectricllc.com`. Hablamos Español.

## Local development

```bash
npm install
cp .env.example .env
npm run dev
```

The dev server binds `0.0.0.0:$PORT` (port 3000 if `PORT` is unset). It serves the Vite app and the same Hono `/api` routes the Pages Function uses.

Leave `DATABASE_URL` empty to use the in-memory store. Content lasts until the process stops, and the panel signs in as:

- Email: `admin@cruzelectricllc.com`
- Password: `CruzAdmin2026!`

Set `ADMIN_PASSWORD` (and optionally `ADMIN_EMAIL`) if you want a different first admin. That password is used only when the user table is empty.

## Cloudflare Pages

Project name: `cruzelectric-llc`.

Connect the GitHub repository in the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**. Set the production branch, build command `npm run build`, and build output directory `dist`. Pages compiles `functions/` (including `functions/api/[[route]].ts`) on that build. The same project can be deployed from this machine:

```bash
npm run build
npx wrangler pages deploy dist
```

`wrangler.toml` sets `pages_build_output_dir = "dist"` and does not set a Worker `main` entry. Check the Functions bundle before deploying:

```bash
npx wrangler pages functions build
```

### Environment variables and secrets

In the Pages project, open **Settings → Environment variables** and add these for Production (and Preview, if you use it). Mark the secrets as encrypted:

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string. Prefer the pooled host (`-pooler`). |
| `SESSION_SECRET` | Long random string. Signs stateless admin session tokens (HMAC-SHA256). |
| `RESEND_API_KEY` | Resend API key. |
| `EMAIL_FROM` | From address on a domain verified in Resend, for example `CruzElectric <info@cruzelectricllc.com>`. |
| `NOTIFICATION_EMAIL` | Internal inbox for new requests. Bid requests are also sent to `bids@CruzElectricllc.com`. |
| `APP_URL` | Public origin used in the sitemap and email links. Example: `https://cruzelectric-llc.pages.dev`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional. Creates the first admin only when no admin user exists yet. |

From the CLI, the same values can be set with `npx wrangler pages secret put <NAME>` while the project is linked.

Without `RESEND_API_KEY` and `EMAIL_FROM`, mail is not delivered. The panel records each message as **Logged Preview**, with the full text, instead of reporting it as sent. A failed Resend call is recorded as **Failed**. A successful call is **Sent**.

`EMAIL_FROM` must use a domain you have verified in Resend. An unverified domain returns Failed.

For `wrangler dev`, put the same keys in `.dev.vars` (Wrangler does not read `.env` for secrets). `.dev.vars` is gitignored.

## Scripts

```bash
npm run typecheck
npm test
npm run build
npx wrangler pages functions build
```

`npm run build` writes the SPA to `dist/`. Cloudflare Pages serves that directory and routes `/api/*`, `/sitemap.xml`, and `/robots.txt` through Pages Functions. Set `ADMIN_PASSWORD` before the first production request so Neon does not stay without an admin.

## What is stored

- Site copy, services, projects, insights, FAQs, and requests live in Postgres `documents` (JSONB).
- Admin passwords are PBKDF2-SHA256 hashes. Sessions are signed tokens, not server-side session rows. Changing the password invalidates older tokens.
- Photos attached to a request are stored in `media_files` and served to signed-in staff from the booking record. Nothing is written to the local disk.
- Schema creation uses `IF NOT EXISTS`. Seed rows use `ON CONFLICT DO NOTHING`, so a restart does not overwrite edits.

If `DATABASE_URL` is missing or is not a `postgres://` URL, the app uses the in-memory store. A configured URL that cannot be reached returns an error. It does not silently fall back.

## Office panel

`/admin` has six sections: Overview, Requests & Bids, Website & Hero, Services & Projects, Insights & FAQs, and Email & Settings. Edits are saved through the API and the public pages read the same records.

The homepage checklist (“Project scope & bid readiness”) is a preparation tool. It does not calculate a price, and a preferred date on a form is not a booked visit.
