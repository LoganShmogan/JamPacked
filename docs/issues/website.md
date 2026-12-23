# Website (landing, pricing, legal, account)

**Priority:** High · **Status:** In progress

## Problem
`jampacked.co.nz` and `www` redirected to the Flutter app at `app.jampacked.co.nz`, with nothing to tell
visitors what JamPacked is. Decision: a separate **Next.js** site, sharing the Convex backend and (later)
Clerk sign-in.

**Done so far:** `web/` has the landing page (how it works, features, programmes, FAQ) and the owner
dashboard (`/admin`). It's a static export (`web/out/`), so `deploy/deploy.sh` uploads it to Cloudflare Pages
(`jampacked-site`) for `jampacked.co.nz`; `www` redirects there.

## Design
- New folder `web/` in this repo (Next.js App Router, TypeScript), deployed to Cloudflare Pages from `web/` (static export).
- `www.<domain>` is the website; `app.<domain>` is the Flutter web app (also on Cloudflare Pages).
- Uses the `convex` npm client against the same deployment (`backend/convex`), and `@clerk/nextjs`.

Pages:
- **Public:** home / landing, features, NP1 / NP2 / NP3 explainers, pricing, FAQ, contact / support,
  download (links to App Store, Google Play and `app.<domain>`)
- **Legal:** see [legal-documents.md](legal-documents.md)
- **Signed in:** pick a business, checkout, billing (Stripe Customer Portal), team summary
- **Reports:** see [customer-reports.md](customer-reports.md)
- **Owner only:** see [owner-dashboard.md](owner-dashboard.md)

## To do
- [x] Scaffold `web/` (Next.js, Convex client, Tailwind), add to the README and DOCUMENTATION.md
- [x] Landing page with features, programmes and FAQ; contact by email
- [x] Store page (`/store/`): a plan per programme (NP1 free, NP2, NP3, Custom), monthly / yearly, with the
  yearly saving and the 30-day money-back guarantee. Prices and Stripe Payment Links are set in
  `web/src/lib/site.ts` (`pricing`); a paid plan without a Payment Link opens an email instead, NP1 opens the app
- [x] After-payment page (`/welcome/`): sends Android to Google Play, iPhone/iPad to the App Store, and
  everything else to the web app (phones also go to the web app until the store URLs are set in `site.ts`).
  Set each Payment Link's confirmation page to `https://jampacked.co.nz/welcome/` in Stripe
- [x] Decide prices (see [billing-stripe.md](billing-stripe.md)); shown on the store, FAQ, programme pages and home page
- [x] Create the Payment Links (NP2, NP3, Custom × monthly / yearly) and fill in `checkoutUrls` in `site.ts`
- [x] Production and "enter it once" on the home, features and FAQ pages
- [x] Help page (`/help/`, in the header menu): the app's how-to guides, synced from
  `app/assets/help/guides.json` before each build (`npm run sync-guides`; a test fails if they drift)
- [x] Screenshots of the app (`web/public/screenshots/`, made by `app/screenshots/` with demo data) on the
  home page ("See it in action"), the features page ("A look inside") and the Help page
- [ ] Support chat on `/help/` ([support-chatbot.md](support-chatbot.md))
- [x] Legal index page (`/legal/`) in the header menu (desktop and phone), linked from each legal document;
  legal documents updated for plans, money-back, production and customer details
- [x] Programme pages (`/programmes/`, `/programmes/np1|np2|np3|custom/`), contact page, legal pages
  (`/legal/terms|privacy|cookies/`, drafts), mobile menu
- [x] SEO: per-page titles, descriptions and canonical URLs; JSON-LD (Organization, SoftwareApplication with
  offers, FAQPage, BreadcrumbList); every public page in the sitemap; `/welcome/` and `/admin/` not indexed
- [ ] Download section with App Store / Google Play badges (once the apps are listed)
- [ ] JamPacked email addresses: the site uses `contact@` and `support@savepoint.co.nz` until they exist (`web/src/lib/site.ts`)
- [ ] Add Clerk (`@clerk/nextjs`) once [clerk-authentication.md](clerk-authentication.md) is done
- [ ] Sign in / sign up with Clerk, then choose or create a business and go to checkout
- [ ] Billing page (Checkout + Customer Portal; see [billing-stripe.md](billing-stripe.md))
- [x] SEO basics: titles, descriptions, Open Graph image (`og.png`: logo and hero jar on mulberry), sitemap, robots.txt
- [ ] A proper 1200×630 Open Graph image and a Google Search Console property
- [x] Serve the site on `jampacked.co.nz` / `www` from loganserver (`deploy/`, DOCUMENTATION.md §14)
- [x] Put it live with `./deploy/deploy.sh` (27 Oct 2026): `jampacked.co.nz` and `www` now serve the site
- [ ] Cloudflare Pages project, domains (deploy script done, see DOCUMENTATION.md §14), preview deployments per branch (when moving off loganserver, see
  [hosting-and-backups.md](hosting-and-backups.md))
- [x] Flutter web build on `app.<domain>`

## Notes
- Write the copy carefully: say the programme modules are *based on* MPI guidance; don't imply MPI or
  FSANZ endorse the product.
