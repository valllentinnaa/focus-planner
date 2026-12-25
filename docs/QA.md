# QA: every change, before it ships

Real people use Focus Planner. Nothing merges until all of this passes.

## 1. Automatic checks (CI runs them on every push)

- `npm run typecheck`, `npm run lint`, `npm test` (unit and component tests)
- `npm run e2e`: end-to-end on the demo build, desktop **and** phone, light and dark (`e2e/`).
  Every test also fails on any uncaught error in the page.
- Database: migrations apply, **run a second time** without errors, and `supabase test db` (pgTAP) passes.

## 2. New tests with every change

- A feature gets an end-to-end test of its main path in `e2e/smoke.spec.ts`.
- A bug gets a test that fails without the fix (check that it does), then the fix.
- Database rules (RLS, triggers, constraints) get a pgTAP test in `supabase/tests/database/`.

## 3. Backwards compatible, always

People keep the old app open (PWA, phones) while a new version ships, and SQL is run by hand
before the merge. So both orders have to work:

- **Old app + new database.** Migrations only add: new tables, new nullable or defaulted columns,
  new functions. No dropping or renaming a column or table the live app uses, no new NOT NULL
  without a default, no tighter check that current data or the live app could fail. Removing
  something takes two releases: stop using it, ship, then drop it.
- **New app + old database** (between the merge and the SQL). Profile and document saves leave out
  columns the database doesn't know yet (`saveRow`), so settings keep saving. New features that
  need new tables may stay empty until the SQL runs; they must not crash.
- Migrations are idempotent (`if not exists`, `drop … if exists` before create, `on conflict`).
- Stored data keeps working: read with defaults (`row?.x ?? default`), never assume a new field.

## 4. Look at it

- Screenshots of the changed screens on desktop and phone (light and dark when colours change)
  before asking to ship. Check overlays too: sheets, dialogs, the bottom bar.

## 5. Ship order

1. Run the new SQL in Supabase (safe for the live app).
2. Merge.
3. Deploy functions if they changed.
