# Deploying thenaturelibrary.org

This page is for whoever works on the site, and for their Claude Code. It explains how a change gets
from this repo onto thenaturelibrary.org now that the site runs on its own server and no longer on Vercel.

**In one line:** once deploys are turned on, push to `main` and the site updates about three minutes later.
Push to `preview` and <https://preview.thenaturelibrary.org> updates instead (see "Previews").

## Where things stand (3 December 2026)

- **Readers are served by the new server.** thenaturelibrary.org has pointed at it, behind Cloudflare, since the
  evening of 3 December 2026. <https://thenaturelibrary.org/__version> shows the commit that is live.
- **`vercel --prod` no longer reaches readers.** It still updates the old Vercel project, which stays deployed for
  about two weeks as the way back, but the domain does not point at it. A change shipped that way is seen by nobody.
- **What is live** is your code as you deployed it to Vercel on 21 November, plus pull request #2 here (the shelf
  searches when it scrolls into view, not on page load). Vercel kept a copy of the source you uploaded; Derek
  put it, unchanged, in a **private** repository, `JDerekLomas/nature-library-live` (`main` there: this repo's
  `main` of 19 October, then one commit with the live code, then #2). Nothing in it was published here.
- **Deploys from this repo are off** until Derek sets `DEPLOY_ENABLED` (below). Until then, pushing to `main`
  changes nothing on the site, and the server keeps serving the build above.

## Before the first deploy: put the live code on `main`

GitHub's `main` here is still the code of 19 October, without sign-in, the school, the apothecary or the maps.
The server builds **only what is on this repo's `main`**. If deploys were turned on now, the next push would
put the October site live. So the first push must contain everything that is live:

1. Your current local code (it is what you deployed on 21 November, if you have not changed it since), **with
   pull request #2 merged into it**. Without #2 the shelf goes back to searching on every page load; on 2 and
   3 December that turned each automated page view into a search on sourcelibrary.org.
2. If you are not sure your copy matches what is live, ask Derek for read access to `nature-library-live` and
   compare, or start from it: its `main` is exactly what readers see.
3. Merge this pull request too, so `deploy/` and the workflow are on `main`.
4. Tell Derek the commit. He checks it against what is live and turns deploys on: the repository variable
   `DEPLOY_ENABLED = true`. From then on every push to `main` goes live, as described below.

Do not use `vercel --prod` any more.

## How a push becomes a deploy

1. You push (or merge a pull request) to `main`.
2. The **Deploy** workflow (`.github/workflows/deploy.yml`) starts on GitHub Actions. It sends the server
   one command: "deploy this commit".
3. The server fetches that commit from this repo, runs `npm ci` and `next build`, and swaps the new build in.
   The env values come from a file on the server; the workflow never sees or prints them.
4. The server checks that the home page answers within 90 seconds. **If the new build fails, or does not answer,
   the site stays on (or goes back to) the version that was live.** A broken build cannot take the site down.

A build takes about two minutes on the server, three minutes end to end. Two pushes in a row deploy one after the other.

## Did it work?

- **The workflow run:** the repo's **Actions** tab → **Deploy**. Green means the commit you pushed is live; the
  run's summary shows the live commit. If it is red, open the step that failed. "next build failed" means a
  build error, shown in the log just above, and the live site is unchanged.
- **The site itself:** <https://thenaturelibrary.org/__version> shows the commit that is live.

## Rolling back

**Actions → Deploy → Run workflow**, and type an older commit's SHA (or a branch name) into the box. That commit
goes live. The last three builds are kept on the server, so going back to one of them takes a few seconds;
anything older is rebuilt (about two minutes).

You can also fix forward: revert the commit on `main` and push.

## Running it locally

```bash
npm ci
# create .env.local with the three values below
npm run dev                  # http://localhost:3000
```

`.env.local` needs `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
These are the same values as before; the two Supabase ones are on the Supabase project's API settings page.
Never commit `.env.local` (`.gitignore` already keeps it out). This repo is public.

To try it the way the server runs it: `npm run build && npm start`.

## Adding or changing an env var

The server's values live in one file on the server, which only Derek can change. To add or change one:

1. Tell Derek the **name**, and whether it is public (`NEXT_PUBLIC_…`, built into the pages) or server-only.
2. Send the **value** privately (not in an issue, a commit or a pull request).
3. Once he has set it, redeploy: push anything to `main`, or **Run workflow** on `main`. `NEXT_PUBLIC_` values
   are baked in at build time, so a redeploy is needed for them to take effect.

## What replaced each Vercel feature

| On Vercel | Now |
|---|---|
| Push / `vercel --prod` deploys | Push to `main` deploys (this page). |
| Instant rollback | **Run workflow** with an older commit (above). |
| Env vars in the dashboard, `vercel env pull` | A file on the server, changed by Derek. No pull command: you keep your own `.env.local`. |
| Runtime logs | Not self-serve yet. Ask Derek for the log around a time and a URL, soon after: at December's traffic the server's request log covers only a few hours. |
| Preview deployments | One shared preview: push to `preview`, see it at preview.thenaturelibrary.org (below). |
| Firewall: AI bots blocked, other bots challenged | Cloudflare in front of the site ("Block AI bots", Bot Fight Mode, which also challenges scripts such as `curl` from servers), the same AI user-agents refused by the server, and `robots.txt` (`src/app/robots.ts`) listing them. |
| CDN caching | Cloudflare caches pages at the edge; `/_next/static` files are cached forever. Signed-in visitors are never served a cached page. |
| Data cache (ISR / `fetch` revalidate) | Same Next.js behaviour, on the server's disk. The cache is kept across deploys and trimmed daily. |
| Analytics, Speed Insights | Were not in use. |

### Previews

There is one shared preview site: **<https://preview.thenaturelibrary.org>**. It shows whatever is on the `preview`
branch of this repo. It is one preview, not one per pull request.

- **To preview a change:** push it to `preview`. For example, from your feature branch:
  `git push -f origin HEAD:preview`. The **Deploy preview** workflow (`.github/workflows/deploy-preview.yml`)
  builds it on the same server as the live site, and it appears at the preview address about three minutes later.
  The live site is not touched: the preview is a second copy of the site with its own builds, on its own port.
- **Which commit is on the preview:** <https://preview.thenaturelibrary.org/__version>, or the workflow run's summary.
- **To reset the preview to the live code:** `git push -f origin main:preview`.
- **To go back one preview build:** push the older commit to `preview` again (the last three builds are kept, so it
  takes seconds).
- The preview is switched on and off together with production deploys (`DEPLOY_ENABLED`). The server only builds
  commits that are on the `preview` branch, so the preview always shows something you pushed there.
- Search engines are told not to index it (`X-Robots-Tag: noindex`), and its `robots.txt` disallows everything.
- The preview has its own data cache, which starts empty. Its first page views call iNaturalist, GBIF and Wikipedia
  from the same address as the live site, and iNaturalist limits that address (below). So a page that needs
  iNaturalist (a taxon page, for example) can answer 500 on the preview the first time, while the live site, whose
  cache is warm, serves it fine. Reload it a minute later. Look at a handful of pages, not hundreds.
- A preview build waits for a production build that is already running, and the other way round; the server builds one
  at a time. The preview runs with less CPU and memory than the live site, so it cannot slow the live site down.

**The preview uses the same database as the live site** (your Supabase project). Anything you do on the preview
that writes (a journal entry, a sign-up, a deletion) is real and shows up on thenaturelibrary.org too. There is no
separate test database. If you need one, say so and it can be added.

**Sign-in on the preview** works only after you add the preview address to your auth settings. Until then, signing in
on the preview sends you back to the live site (or fails), and nothing else on the preview is affected. The live code
signs in with Supabase Auth, by Google (Google's own button, and the redirect fallback) and by email link or code. Two places:

1. **Supabase** → your project → Authentication → URL Configuration → **Redirect URLs**: add
   `https://preview.thenaturelibrary.org/**`. Both Google (redirect) and the email link come back through
   `/api/auth/callback?next=…` on the address you signed in from; without this entry Supabase sends the reader to the
   Site URL (the live site) instead.
2. **Google Cloud** → APIs & Services → Credentials → the OAuth client whose ID is `NEXT_PUBLIC_GOOGLE_CLIENT_ID` →
   **Authorized JavaScript origins**: add `https://preview.thenaturelibrary.org`. Google's sign-in button refuses to
   load on an origin that is not listed. The **Authorized redirect URIs** stay as they are (they point at Supabase,
   not at the site).

The preview's env values are the live site's, except `NEXT_PUBLIC_SITE_URL=https://preview.thenaturelibrary.org`.
If you change an env var for the live site and want it on the preview too, say so: they are two files on the server.

## Things to know when changing the code

- **iNaturalist limits requests per address.** On Vercel the site's calls came from many addresses; now they come
  from one. Above roughly one request a second, iNaturalist answers HTTP 429. A page rendered for the first time
  then fails (the code throws, correctly, so the failure is never cached). Two things would help, and both are your call:
  - send a `User-Agent` naming the site and a contact on every iNaturalist call (iNaturalist asks for this), and
  - pass iNaturalist calls in `src/lib/fetch-json.ts` through a small in-process queue (for example, at most two at a time),
    and wait for `Retry-After` on a 429 instead of retrying after 0.6 s.

  The server pre-fills the cache by walking the sitemap slowly, so most pages are warm already.
- The server runs `next start` on Node 24. No `output: "standalone"` or other config is needed. The home page `/`
  must answer 200 for a deploy to count as healthy.
- The path `/__version` is answered by the server, not by Next.
- `deploy/server/` holds copies of the server's scripts and config, for reference. **Editing them does not change the
  server**; ask Derek if something there should change.
- Never put a server address, key or token in this repo. The deploy settings live in GitHub's Actions secrets.
