# Abangers

Boarding house discovery & matching platform. "Abang" means rent in
Bisaya — Abangers are the renters. Renters (students/workers) search
boarding house listings; landlords post and manage them.

Team CaNAl (Camilotes, Napoles, Alcover) · MVP due Week 8.

- **Project board:** [abangers scrum project](https://github.com/users/zedric-git/projects/3)
- **For AI coding assistants:** see [AGENTS.md](./AGENTS.md) (also the
  best deep-dive on project rules for humans).

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind + shadcn/ui · Supabase
(Postgres + Auth + Storage) · React Hook Form + Zod

## Getting started (do this once, on your own machine)

You need **Node.js 22+** (CI uses 22 — see `.nvmrc`) and **npm**.

1. **Clone and install**

   ```bash
   git clone https://github.com/zedric-git/abangers.git
   cd abangers
   npm install
   ```

   Open the folder in VS Code and accept the prompt to install the
   recommended extensions (Prettier, ESLint, Tailwind, Vitest). The
   repo's `.vscode/settings.json` then formats and fixes lint on save,
   the same way CI checks it.

2. **Get the Supabase keys.** The whole team shares **one** hosted
   Supabase project — don't create your own. Ask the PM for the
   Project URL and anon key (Supabase dashboard → Settings → API).

3. **Set up your env file**

   ```bash
   cp .env.example .env.local
   ```

   Paste the two values from step 2 into `.env.local`. Also ask the PM
   for the seed accounts' password and put it in `SEED_PASSWORD` (see
   "Test accounts" below). `.env.local` is gitignored — never commit
   real keys.

4. **Link the Supabase CLI.** The CLI is a project devDependency (not a
   global install), so always prefix it with `npx`:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```

   The project ref is the subdomain of the Project URL
   (`https://<project-ref>.supabase.co`). `link` asks for the database
   password — get it from the PM.

5. **Run it**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000.

The shared database already has the schema and seed data, so you don't
need to run migrations or the seed to start developing. You never apply
migrations yourself: CI does it after your PR merges (see below).

## Test accounts

`supabase/seed.sql` creates these accounts (already confirmed, ready to
log in). They all share one password, which the PM sends you privately:
put it in `.env.local` as `SEED_PASSWORD`. It's never written in this
repo, because the repo is public and the admin account can open every
landlord's ID photos (#319), so never put it in a file, an issue, a PR
or an AI chat.

| Email                     | Name            | Role     | Listings | Verified           |
| ------------------------- | --------------- | -------- | -------- | ------------------ |
| `landlord1@abangers.test` | Maria Santos    | landlord | 3        | yes                |
| `landlord2@abangers.test` | Jun Dela Cruz   | landlord | 3        | no                 |
| `landlord3@abangers.test` | Rosa Villanueva | landlord | —        | waiting for review |
| `renter1@abangers.test`   | Ana Reyes       | renter   | —        | —                  |
| `renter2@abangers.test`   | Paolo Garcia    | renter   | —        | —                  |
| `admin@abangers.test`     | Abangers Admin  | admin    | —        | —                  |

All three landlords have a complete profile, but only a verified
landlord can create listings, so use landlord1 for that. Try the
verification flow on landlord2, and review landlord3's verification as
the admin: the DB tests need landlord1 verified, landlord2 not, and
landlord3 waiting for review. Nobody can become an admin from the app;
the admin account only comes from the seed (or SQL).

If the seed data gets messed up, run `npm run db:seed` — it's safe to
re-run and puts the seed accounts, listings and verifications back
without touching anything else (the accounts keep their password). It
also uploads the seed verifications' sample ID photos, signing in as the
seed landlords, so it needs `.env.local` with `SEED_PASSWORD`. CI also
re-runs it after every PR that changes the database.

## Everyday commands

| Command                 | What it does                                                             |
| ----------------------- | ------------------------------------------------------------------------ |
| `npm run dev`           | Local dev server                                                         |
| `npm run check`         | **What CI's `checks` job runs** — run before opening a PR                |
| `npm test`              | Unit tests (`*.test.ts`, Vitest)                                         |
| `npm run test:db`       | RLS tests (`*.db.test.ts`). CI runs them; by hand they hit the shared DB |
| `npm run format`        | Auto-format with Prettier                                                |
| `npm run db:seed`       | Load/reset test accounts + sample data (safe to re-run)                  |
| `npx shadcn add <name>` | Add a shadcn/ui component                                                |

`npm run check` runs, in order: Next.js type generation, `tsc`, ESLint,
the Prettier check, the migration check (`scripts/check-migrations.mjs`),
the invisible-character check (`scripts/check-invisible-chars.mjs`) and
the unit tests. CI's `checks` job runs the same steps plus a production
build, and its `database` job tests the migrations (below). A
pre-commit hook (Husky) auto-formats staged files, so most formatting
happens for you on `git commit`.

> [!WARNING]
> `npx supabase db reset --linked` **wipes the shared database for the
> whole team** — every account and listing, not just yours — then
> re-runs migrations and the seed. Nobody can log in as a test account
> afterwards until the PM runs the CI workflow on `dev` with "apply"
> ticked, which sets their password again. Ask in the group chat before
> running it.

## How we work

- **Branches:** `feature/*` → `dev` → `main`. `dev` is the default
  branch and is protected — nobody (admins included) can push to it
  directly. Cut your branch from the latest `dev`, open a PR into
  `dev`, and merge once CI passes. `dev` goes to `main` only at the end
  of each sprint. Full rules and the sprint schedule are in
  [AGENTS.md](./AGENTS.md#branching-strategy).
- **Branch names:** `feature/<task>`, `fix/<bug>`, `chore/<tooling>`,
  `docs/<what>` — e.g. `feature/login-form`.
- **Issues:** every task is an issue on the
  [project board](https://github.com/users/zedric-git/projects/3),
  titled with its sprint ID (e.g. `[S1-02.1] Build login form UI`).
  The board is the source of truth for what's done and who's on what.
- **Plans:** no code until there's a plan. Post yours as a comment on
  the issue and wait for the PM's 👍 before you start building — a
  small fix needs only a few lines. The template and rules are in
  [AGENTS.md](./AGENTS.md#plan-before-you-build).
- **PRs:** write `Closes #<issue>` in the PR description so the issue
  closes and the board card moves to Done automatically when it merges.

### A typical task, start to finish

```bash
# 1. post your plan on the issue and wait for the PM's 👍 — no code before this
git switch dev && git pull                 # 2. start from the latest dev
git switch -c feature/listing-search       # 3. one branch per task
# ...build what the plan says, commit as you go...
npm run check                              # 4. same checks as CI
git push -u origin feature/listing-search  # 5. then open a PR into dev
```

**Changing the database?** Add a new file in `supabase/migrations/`
(highest number on `dev` + 1 — never edit an existing one), with RLS
policies **and** grants, and a `*.db.test.ts` case for each policy. Then
just open the PR. CI does the rest:

- **On your PR**, the `database` job runs every migration, the seed and
  every DB test on a throwaway Supabase (never the shared one). If
  `src/types/database.ts` needs updating, a bot commits it to your
  branch: run `git pull` before you push again.
- **After it merges**, the `apply-database` job applies it to the shared
  database, re-runs the seed and the DB tests there, and comments on
  your PR with the result, tagging the team.

Don't run `npx supabase db push` or `npm run db:types` yourself. The
full checklist is in
[`.claude/skills/new-migration/SKILL.md`](./.claude/skills/new-migration/SKILL.md),
and how the automation works is in
[AGENTS.md](./AGENTS.md#database-supabase).

### Using Claude Code (optional)

The repo ships shared Claude Code config in `.claude/`: safe commands
are pre-approved, dangerous ones (`db reset`, force-push, pushing to
`dev`/`main`) are blocked, and a hook stops it from editing applied
migrations. It also adds three commands that automate the workflow
above:

- `/start-task <issue>` — read the issue, write and post the plan, and
  cut the right branch once the PM approves it
- `/new-migration <description>` — write a migration the safe way
- `/open-pr` — run the checks and open a PR into `dev` that links the
  plan

They're plain Markdown checklists in `.claude/skills/`, so they're
worth reading even if you don't use Claude Code.

## Project structure

```
src/
  app/                     routes only (App Router)
    (auth)/                profile-setup (login/sign-up is the modal on the home page)
    dashboard/landlord/    dashboard, profile (+ profile/verify), listings (new, [id], [id]/edit)
    dashboard/renter/      renter dashboard
    dashboard/admin/       verifications waiting for review (+ verifications/[id] to review one)
    listings/              public search + listings/[id] detail
  components/ui/           shadcn/ui primitives (generated by the CLI)
  components/map/          Leaflet/OpenStreetMap maps (client-only)
  components/              shared components (listing form, cards, modals, ...)
  lib/auth/                login routing, sign-up, log out, who can post
                           listings, submitting a landlord verification,
                           where a landlord stands (the dashboard's status),
                           and the admin's review of verifications
  lib/supabase/            Supabase clients (browser, server) + session refresh
  lib/validations/         Zod schemas — single source of truth for data rules
  types/                   database.ts (generated — don't edit) + derived types
  __tests__/               database (RLS) tests + helpers
  proxy.ts                 refreshes the auth session on every request
                           (Next.js 16's name for middleware.ts)
supabase/
  migrations/              SQL migrations, applied in order (0001, 0002, ...)
  seed.sql                 test accounts + sample listings
  set-seed-password.sql    sets the test accounts' password (CI only)
  seed-storage.mjs         uploads the seed's sample files (seed-storage/)
  config.toml              settings for CI's throwaway Supabase only
scripts/                   repo checks run by `npm run check` and CI, and
                           the scripts CI's database jobs run
.claude/                   shared Claude Code settings, hooks and skills
```

## Adding a UI component

shadcn/ui components aren't an npm package — the CLI copies the
component's source into `src/components/ui/`, so you own and can edit
the code directly.

```bash
npx shadcn add button
```

## Team

| Member           | GitHub                                             | Role            |
| ---------------- | -------------------------------------------------- | --------------- |
| Zedric Camilotes | [@zedric-git](https://github.com/zedric-git)       | Project Manager |
| EJ Kate Alcover  | [@ejkatealcover](https://github.com/ejkatealcover) | Co-developer    |
| Chielsea Napoles | [@chilsi-n](https://github.com/chilsi-n)           | Co-developer    |
