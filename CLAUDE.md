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
│   ├── lib/supabase.js     # the single Supabase client
│   ├── components/         # shared UI (Layout, Footer, ProtectedRoute, ...)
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
- All logged-in users may read `departments`.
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

### Working style
- The project owner is not a programmer and is learning. Explain what you are about to do, and why, in plain words before doing it.
- Keep it simple: no extra libraries unless they are clearly needed.
- After every security change, describe how to test it (e.g. log in as an employee and try to change your own status: it must fail).
- Update this file when the stack, structure or rules change.
