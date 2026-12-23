# Working on JamPacked (for AI agents and new developers)

Read [docs/HANDOVER.md](docs/HANDOVER.md) before changing anything: the design and code decisions, the
rules that must not be broken, and the traps. [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) is the
reference for how each part works.

## Layout
- `app/`: Flutter app (Android, iOS, web app). `backend/`: Convex functions and schema (read
  `backend/convex/_generated/ai/guidelines.md` first). `web/`: Next.js 16 static website and owner dashboard
  (read `web/node_modules/next/dist/docs/` first; Tailwind 4 is configured in `web/src/app/globals.css`).

## First run after cloning
`scripts/fetch-satoshi.sh` (the Satoshi font is git-ignored for licence reasons).

## Checks before any pull request (all three must stay at 100% coverage)
- `cd backend && npm run typecheck && npm run test:coverage`
- `cd app && flutter analyze && flutter test --coverage && dart run tool/check_coverage.dart`
- `cd web && npm run lint && npm run test:coverage && npm run build`

## Never
- Delete records in the backend (`db.delete`/`db.replace`); void, archive or deactivate instead.
- Skip `requireMember` or `inBusiness` in a business function, or take identity from arguments.
- Trust the app for a rule: validate every number and date in Convex too.
- Put prices, buy buttons or payment links in the phone apps.
- Commit secrets, keystores, `key.properties` or the Satoshi font files (the repo is public).
- Use brand pinks for pass/fail; status colours stay green, amber and red.

## Always
- The simplest change that works, at the shared choke point rather than in many places.
- Comments that explain why, in plain English. NZ spelling. "JamPacked", one word.
- A line under "Unreleased" in CHANGELOG.md, written for the people who use JamPacked.
- Ask before deleting files or doing anything outward-facing (push, deploy, email).
