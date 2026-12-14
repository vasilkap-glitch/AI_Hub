# AI Use-Case Tracker

Employees log how they use AI at work; a manager reviews the entries and sees a dashboard of
hours saved per week. Source of truth for requirements: the project spec PDF (AI Implementers
Academy, Dec 7, 2026).

## Stack

- **Vite + React** (JavaScript) for the frontend
- **supabase-js** for auth and database access (Supabase Postgres + Supabase Auth)
- **Tailwind CSS** for styling
- **Netlify** for hosting; every merge into `main` deploys automatically
- Free tiers only

## Folder structure

```
.
├── CLAUDE.md
├── .env.example            # variable names only, no values (committed)
├── .env                    # real values (never committed)
├── index.html
├── package.json
├── vite.config.js
├── public/
│   └── _redirects          # "/* /index.html 200" so page refresh does not 404
├── src/
│   ├── main.jsx
│   ├── App.jsx             # routes
│   ├── config.js           # GitHub URL, motto, demo manager account
│   ├── index.css           # Tailwind + brand tokens (@theme) + radar animation
│   ├── lib/supabase.js     # the single Supabase client
│   ├── lib/auth.jsx        # AuthProvider / useAuth: session + profile
│   ├── components/         # AuthLayout, AppLayout, Footer, Radar, FormField, ProtectedRoute, ...
│   └── pages/              # Login, Signup, MyUseCases, Review, Dashboard
├── supabase/
│   └── migrations/         # all SQL: schema, triggers, RLS policies, seed data
└── .claude/
    └── skills/<skill-name>/SKILL.md
```

## Database (Supabase)

Table names are fixed by the spec. Columns may be added, never renamed.

- **departments**: `id`, `name`
- **profiles**: `id` (→ `auth.users`), `full_name`, `department_id`, `role` (`employee` | `manager`, default `employee`), `created_at`
- **use_cases**: `id`, `user_id` (→ `profiles`), `title`, `problem`, `ai_tool`, `department_id`, `hours_saved_per_week`, `status`, `manager_comment`, `created_at`, `updated_at`

Allowed values:
- `ai_tool`: ChatGPT, Claude, Copilot, Gemini, Other
- `status`: Idea, Testing, In use, Rejected (default Idea)

### Database decisions (approved 2026-12-14)
- Migrations: `20261214000001_init_schema.sql` (tables, triggers, RLS, grants) and `20261214000002_seed_departments.sql`.
- Sign-up form has a **required Department dropdown** loaded from `departments`. The frontend sends `full_name` and `department_id` in `options.data` of `supabase.auth.signUp`.
- `handle_new_user` trigger creates the profile: `role` is always `employee`; `full_name` from metadata (fallback: email prefix); `department_id` from metadata only if it is a valid uuid of an existing department, otherwise NULL. It never fails sign-up (dashboard-created users have no metadata).
- `profiles.department_id` stays nullable.
- `status` / `manager_comment` are protected by the `protect_use_case_fields` trigger (option B): employees cannot set them on insert or change them on update; managers may change only these two fields on other people's rows.
- `role` is protected twice: column grant (`authenticated` may update only `full_name`, `department_id`) plus the `protect_profile_role` trigger. Changes made as `postgres` (Supabase dashboard / SQL Editor) are allowed.
- `public.is_manager()` is `security definer` so policies on `profiles` do not recurse.
- `anon` (signed-out visitors) may only SELECT `departments` (needed for the sign-up dropdown). `anon` gets nothing else.

## Local commands

```
npm install        # install dependencies
npm run dev        # start the dev server (http://localhost:5173)
npm run build      # production build into dist/
npm run preview    # serve the production build locally
```

Before `npm run dev`: copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`.

## Rules you must follow

### Security (enforced in the database, not the UI)
- Enable Row Level Security on every table. No table without RLS and explicit policies.
- Hiding a button is not security. Every permission must be enforced by RLS, a trigger or a database function.
- An employee may read, create, edit and delete only their own use cases.
- An employee must never be able to change `status` or `manager_comment`, even on their own rows. Use a trigger or database function; explain the options before writing one.
- No user may change their own `role`. New profiles always get `employee`. The manager role is set by hand in the Supabase dashboard.
- Managers may read all use cases and update only `status` and `manager_comment` on others' rows.
- Everyone, including signed-out visitors, may read `departments` (for the sign-up dropdown). Signed-out visitors may read nothing else and write nothing.
- Use only the publishable (anon) key in the frontend.
- Never put the service_role key in the frontend, the repository or Netlify.

### Secrets
- `.env` is in `.gitignore` and never goes to GitHub.
- `.env.example` is committed with variable names and no values.
- Never print, log or hard-code a key in source files.

### Git workflow
- `main` must always be deployable. Never commit directly to `main`.
- Every feature gets its own branch (`feature/auth`, `feature/use-case-form`, `feature/manager-review`, `feature/dashboard`) and is merged through a pull request on GitHub.
- Commit often, with messages that say what changed.
- Run `npm run build` successfully before opening a pull request.

### Database changes
- Every schema, trigger, policy or seed change is saved as SQL in `supabase/migrations/`, so the database can be rebuilt from the repository.
- Show the plan for schema and RLS changes and wait for approval before writing them.

### Design (Trans·Ability "AI radar" brand, no Würth branding)
- Interface language: English.
- Colors (tokens in `src/index.css`): `ink` #111111, `gold` #D4AF37, `paper` #F7F6F2. Use `gold-text` (#7A5C00) for gold-toned text on light backgrounds; plain `gold` there is decoration only (borders, bars, badges on ink).
- Fonts: Space Grotesk (`font-display`) for headings and big numbers, Inter (`font-sans`) for everything else.
- Logo `public/transability_icon.svg`; the name TRANS·ABILITY is HTML text. Motto: "From scattered to clear."
- Login and sign-up use `AuthLayout` (dark gradient, radar rings with slow sweep, brand first). The radar respects `prefers-reduced-motion`.
- Inner pages use `AppLayout`: flat `paper` background, dark header with logo, white cards and tables with gold accents. No radar animation on inner pages.
- Footer on every page: left "© <current year> Trans·Ability" (year computed automatically), right the GitHub repository link. The motto appears only on login and sign-up, never in the footer.
- All text must meet WCAG AA contrast (4.5:1 for normal text). Check new color pairs before using them.

### Responsive (every page)
- Every page must work at **1366px, 768px and 375px** widths, with no horizontal scrolling.
- Login and sign-up fit without scrolling on a 1366x768 screen.
- On narrow screens form fields stack in one column.
- The header menu stays usable on narrow screens (wraps, never hides the Log out button).
- Tables become cards on narrow screens (below `sm`/`md`): no horizontal scrolling.

### Working style
- The project owner is not a programmer and is learning. Explain what you are about to do, and why, in plain words before doing it.
- Keep it simple: no extra libraries unless they are clearly needed.
- After every security change, describe how to test it (e.g. log in as an employee and try to change your own status: it must fail).
- Update this file when the stack, structure or rules change.
