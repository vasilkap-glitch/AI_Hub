# AI Hub

Employees log how they use AI at work; managers and reviewers review the entries and sees a dashboard of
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
│   ├── config.js           # GitHub URL (not shown on any page at the moment)
│   ├── i18n/               # en.js (all texts), mk.js (Macedonian, still empty), index.jsx (LanguageProvider, useT)
│   ├── index.css           # all design tokens (@theme), card / button / field classes, radar animation
│   ├── lib/supabase.js     # the single Supabase client
│   ├── lib/auth.jsx        # AuthProvider / useAuth: session + profile + recovery; passes on hasRole
│   ├── lib/roles.js        # hasRole (role ranks), without React so scripts can load it
│   ├── lib/statuses.js     # the seven statuses, flow order, manager transitions, isContentLocked,
│   │                       # canDelete, statusLabel
│   ├── lib/areas.js        # loadDepartments (departments with their areas), formatArea
│   ├── lib/useCases.js     # AI_TOOLS, formatHours, formatDateTime, friendlyError (readable error messages)
│   ├── lib/comments.js     # addComment (insert into use_case_comments), appendComment, splitComments
│   ├── lib/dashboard.js    # pure functions behind the dashboard cards
│   ├── lib/managerAssignments.js  # loads, adds and deletes rows in manager_departments (admin only)
│   ├── components/         # AuthLayout, AuthHeading, AppLayout, Footer, Radar, FormField, ProtectedRoute,
│   │                       # ManagerRoute, ReviewerRoute, AdminRoute, UseCaseForm, StatusBadge, ConfirmDialog, ProblemPreview,
│   │                       # CommentThread, ManagerComment, DeleteUseCase, PasswordInput, AreaSelect, icons (inline SVG), ...
│   ├── components/dashboard/  # one component per dashboard card
│   └── pages/              # LoginPage, SignupPage, ForgotPasswordPage, ResetPasswordPage, MyUseCasesPage, ReviewPage, DashboardPage, DeletedPage, ManagersPage
├── scripts/
│   └── check-i18n.mjs      # npm run check:i18n: missing, unused and duplicate translation keys
├── supabase/
│   ├── migrations/         # schema, triggers, RLS policies, departments and areas seed
│   ├── seed/               # sample_use_cases.sql: fictional sample data for the dashboard;
│   │                       # backfill_manager_comment_at.sql: one-off dates for old comments
│   └── tests/              # comments_security.sql (40 tests), status_rules.sql (98), delete_rules.sql (113), soft_delete.sql (82),
│                           # email_domain.sql (20), manager_assignment.sql (46):
│                           # run in the SQL Editor, end with rollback, every row must be PASS
└── .claude/
    └── skills/<skill-name>/SKILL.md
```

## Database (Supabase)

Columns may be added, never renamed. One exception, approved by Vasilka on 2026-12-24: the old
`departments` table became `areas`, and `department_id` in `profiles` and `use_cases` became `area_id`
(migration `20261224000001_departments_areas.sql`).

- **departments** (company departments, 7): `id`, `code`, `name_en`, `name_mk`, `sort_order`, `created_at`
- **areas** (areas of work inside a department, 14): `id`, `code`, `name_en`, `name_mk`, `short_code`, `sort_order`, `department_id` (→ `departments`), `created_at`
- **manager_departments** (which manager is responsible for which department): `manager_id` (→ `profiles`), `department_id` (→ `departments`), `assigned_by`, `assigned_at`
- **profiles**: `id` (→ `auth.users`), `full_name`, `area_id` (→ `areas`, nullable), `role` (`employee` | `manager` | `reviewer` | `admin`, default `employee`), `created_at`
- **use_cases**: `id`, `user_id` (→ `profiles`), `title`, `problem`, `ai_tool`, `ai_tool_other`, `area_id` (→ `areas`), `hours_saved_per_week`, `status`, `manager_comment`, `manager_comment_at`, `created_at`, `updated_at`, `deleted_at`, `deleted_by` (→ `profiles`, set null)
- **use_case_comments**: `id`, `use_case_id` (→ `use_cases`, delete cascade), `author_id` (→ `auth.users`, set null), `author_name`, `author_role`, `body`, `created_at`

Allowed values:
- `ai_tool`: ChatGPT, Claude, Copilot, Gemini, Würth GPT (with ü, U+00FC), Other
- `ai_tool_other`: the tool's name, required when `ai_tool` = Other (trimmed, 1-50 characters), NULL for every other tool (check `use_cases_ai_tool_other_check`)
- `status`: Idea, Manager approved, Committee approved, In development, Testing, In use (the flow, in this order), plus Rejected, possible at any step (default Idea)

### Current model (2026-12-24, migration `20261224000001_departments_areas.sql`)
Where an older decision below disagrees, this section is the one that is valid.
- **Two levels:** users and use cases are attached to an **area**; the department comes from the area. Names are in `name_en` and `name_mk`; the app shows `name_en` until the translation phase.
- **Four roles by rank:** employee < manager < reviewer < admin; a higher role has all the rights of the lower ones. Every sign-up is `employee`. Roles are changed only in the SQL Editor; `manager_departments` is changed by an admin on the Managers page.
- **Helper functions** (security definer, no access for `anon`): `is_manager()` = manager **or higher**, `is_reviewer()` = reviewer or admin, `is_admin()`, `manages_area(area)` = the user is responsible for the department of that area (it does not check the role).
- **Who changes the status** (trigger `protect_use_case_fields`; the policy `use_cases_update_manager` lets every manager or higher reach every row and the trigger decides):
  - reviewer and admin: any of the seven values, any department;
  - manager: only in the departments in `manager_departments`, and only Idea → Manager approved, Idea → Rejected, Manager approved → Rejected;
  - when the **author's role is manager**, no manager may change the status or the manager comment (their own idea included); only reviewer and admin;
  - employee: never.
- **`manager_comment`** follows the same people and departments as the status.
- **Content lock:** `title`, `problem`, `ai_tool`, `ai_tool_other`, `area_id` and `hours_saved_per_week` can be changed only by the author and only while the status is Idea. After that nobody changes them through the API; new information goes through comments. A reviewer or admin who sets the status back to Idea unlocks the content.
- Content and status / `manager_comment` cannot change in the same update. `id`, `user_id` and `created_at` never change.
- **Who deletes a use case** ("delete" = mark as deleted, trigger `protect_use_case_fields`, see "Database decisions (2026-12-25, soft delete)"):
  - the author, whatever their role: only while the status is Idea;
  - reviewer and admin: any use case, any status, any department (the "Delete" button on My use cases and on Review);
  - a manager who is not the author, and an employee on someone else's use case: never.
  - A delete that is not allowed is refused with 42501, or changes 0 rows when the user does not see the use case. The comments stay. Test: `supabase/tests/delete_rules.sql` (113 tests).
- A comment on every status change is required by the Review page, not by the database.
- `use_case_comments.author_role` allows all four roles.
- Reading: `departments` and `areas` by everyone, also signed out. `manager_departments`: own rows; reviewer and admin all rows. `profiles`, `use_cases` and `use_case_comments`: own rows; manager or higher all rows. (Visibility for employees changes in phase 4.)
- `manager_departments`: only an admin may insert and delete through the API, see "Database decisions (2026-12-25, manager assignment)".

### Database decisions (approved 2026-12-14)
- Migrations: `20261214000001_init_schema.sql` (tables, triggers, RLS, grants) and `20261214000002_seed_departments.sql`.
- Sign-up form has a **required Department dropdown** loaded from `departments`. The frontend sends `full_name` and `department_id` in `options.data` of `supabase.auth.signUp`.
- `handle_new_user` trigger creates the profile: `role` is always `employee`; `full_name` from metadata (fallback: email prefix); `department_id` from metadata only if it is a valid uuid of an existing department, otherwise NULL. It never fails sign-up (dashboard-created users have no metadata).
- `profiles.department_id` stays nullable.
- `status` / `manager_comment` are protected by the `protect_use_case_fields` trigger (option B): employees cannot set them on insert or change them on update; managers may change only these two fields on other people's rows.
- `role` is protected twice: column grant (`authenticated` may update only `full_name`, `department_id`) plus the `protect_profile_role` trigger. Changes made as `postgres` (Supabase dashboard / SQL Editor) are allowed.
- `public.is_manager()` is `security definer` so policies on `profiles` do not recurse.
- `anon` (signed-out visitors) may only SELECT `departments` (needed for the sign-up dropdown). `anon` gets nothing else.

### Database decisions (2026-12-14, migration `20261214000003_add_ai_tool_other.sql`)
- New nullable column `use_cases.ai_tool_other`. The `ai_tool` values stay exactly the same (ChatGPT, Claude, Copilot, Gemini, Other).
- Check: `ai_tool = 'Other'` requires a trimmed, non-empty value of at most 50 characters; every other tool must have NULL.
- Existing 'Other' rows without a name were set to 'Not specified' so the check could be added.
- `protect_use_case_fields` was replaced (`create or replace`) to add `ai_tool_other` to the fields a manager may not change on other people's rows. Employee rules for `status` / `manager_comment` are unchanged.
- No new grants or policies: the table-level grant to `authenticated` already covers the new column, and RLS policies are row-level.
- The dashboard groups by `ai_tool` only, so these rows still count under "Other"; `ai_tool_other` is detail, not a group.

### Database decisions (2026-12-16, migration `20261216000001_add_use_case_comments.sql`)
- New column `use_cases.manager_comment_at`. The trigger `use_cases_set_manager_comment_at` sets it to now when `manager_comment` is added or changed and to NULL when the comment is removed. A value sent by the browser is ignored. A change of `status` alone does not change it.
- `manager_comment` and `protect_use_case_fields` are unchanged: the employee still can never change the comment.
- New table `use_case_comments` for the comments. `body` is 1-1000 characters and not only whitespace. There is no limit on the number of comments.
- The author and the time are locked twice: the column grant lets `authenticated` insert only `use_case_id` and `body` (anything else is refused with 42501), and the `use_case_comments_set_author` trigger fills in `author_id`, `author_name`, `author_role` and `created_at`.
- `author_name` / `author_role` are copies made when the comment is saved, so an employee sees the manager's name without access to the manager's profile. Later name or role changes do not change old comments.
- RLS: only the owner of the use case and managers may read and add comments. There is no update or delete grant or policy: nobody edits or deletes a comment through the app. Only a real DELETE in the SQL Editor deletes the comments of a use case. `anon` gets nothing.
- `author_id` points to `auth.users`, not `profiles`, so the API sees only one link between `use_cases` and `profiles` (the Review page uses it for the author name).
- `supabase/seed/backfill_manager_comment_at.sql` is a one-off script that gave the old demo comments a made-up date. It was run on 2026-12-16.

### Database decisions (2026-12-25, migration `20261225000001_wurth_domain_only.sql`)
- Registration only with `<name>@wurth.com.mk`. The trigger `enforce_wurth_email_domain` (before insert on `auth.users`) trims and lowercases the address and refuses everything else, also a missing address, subdomains and two @. Error code 23514; the browser gets only "Database error saving new user".
- It applies to every way of creating a user, also from the Supabase dashboard. Existing users are not checked. A later change of the email address is not checked either (there is no screen for it).
- `handle_new_user` is unchanged. Test: `supabase/tests/email_domain.sql` (20 tests).
- All test files create their fake users with `@wurth.com.mk` addresses, because of this rule.

### Database decisions (2026-12-25, manager assignment, migration `20261225000002_manager_assignment.sql`)
- `manager_departments`: policies `manager_departments_insert_admin` (admin only, and `assigned_by` must be the admin's own id) and `manager_departments_delete_admin` (admin only). There is no update: an assignment is deleted and added again. A delete that is not allowed gives no error, it deletes 0 rows.
- The trigger `manager_departments_require_manager` refuses (23514) a user whose role is not exactly `manager`, also in the SQL Editor. Existing rows are not checked. When a role changes later, the rows stay but give no rights, and the Managers page does not show them.
- No new policy on `profiles`: an admin already reads every profile through `profiles_select_manager`.
- The area with code `it` is now called "IT and Development" (`name_mk` "ИТ и развој"); its code and id are the same.
- `use_cases_ai_tool_check` also allows `Würth GPT`. `use_cases_ai_tool_other_check` and `protect_use_case_fields` are unchanged. The migration must be in the database before the new code is deployed, otherwise saving a use case with Würth GPT is refused.
- Test: `supabase/tests/manager_assignment.sql` (46 tests). In `status_rules.sql` the reviewer gets a department while still a manager, and F7 expects that an admin may delete an assignment.

### Database decisions (2026-12-25, soft delete, migration `20261225000003_soft_delete.sql`)
- A use case is never deleted from the database through the app. "Delete" is an update that sets `deleted_at`; "Restore" sets it back to NULL. "Deleted" is **not** a status: `status` does not change, so a restored use case has the status it had.
- Who deletes: see "Who deletes a use case". Who restores: only reviewer and admin.
- The trigger `protect_use_case_fields` sets `deleted_at` (now) and `deleted_by` (the user) and ignores the values from the browser. While a use case is deleted, only the restore is possible: no change of content, status or manager comment. Delete or restore together with another change is refused, and so is a new use case that is already deleted.
- Reading: a deleted use case and its comments are visible only to reviewer and admin (policies `use_cases_select_reviewer`, `use_case_comments_select_reviewer`), not to the author or a manager. Nobody adds a comment to it.
- **Every query for lists or numbers must have `.is('deleted_at', null)`**, because reviewer and admin may read the deleted ones too.
- `use_cases_select_own` lets the author see their own row while `deleted_at = now()`, so only inside the transaction that deletes it. Without it PostgreSQL refuses the author's own delete, because the changed row must also pass the SELECT policies. Do not remove it.
- `use_cases` has two links to `profiles` (`user_id`, `deleted_by`), so an embedded select must name one: `profiles!use_cases_user_id_fkey(...)` or `profiles!use_cases_deleted_by_fkey(...)`.
- A real DELETE through the API is not possible for anyone (no grant, no policy). Deleting for good is done by hand in the SQL Editor and also deletes the comments.
- Run the migration right before the new code is merged: the old code cannot delete and cannot load Review after it, and the new code does not work without it.
- Test: `supabase/tests/soft_delete.sql` (82 tests).

## Pages

### Sign up (`/signup`) and confirmation by email
- The form checks the domain first (`WURTH_EMAIL` in `SignupPage.jsx`, the same rule as the trigger): with another domain the message is under the Email field and no request is sent. The address is sent trimmed and in lower case.
- The code works with "Confirm email" in Supabase off and on. With a session in the answer the user goes straight to `/my-use-cases`. Without a session the page shows "Check your email". An address that already has an account gets the same screen when confirmation is on (Supabase answers without identities); never treat that answer differently, it would reveal who has an account.
- Errors go through `signUpError`; the technical text from Supabase is never shown.
- The confirmation link returns to `<site>/login` (`emailRedirectTo`). Supabase, Authentication > URL Configuration > Redirect URLs must contain `<site>/login`.
- Login: `email_not_confirmed` shows a message and "Resend confirmation email" (`supabase.auth.resend`; a double click sends one request). The answer is always "sent", except with no connection, `over_request_rate_limit` and `over_email_send_rate_limit`. The last one may be shown here, unlike on Forgot password, because Supabase checks the password first.
- An expired or used link opens `/login` with `otp_expired` or `access_denied` after # or ?. The page shows a friendly message and removes the error from the address. Mail scanners may open the link first; the address is then already confirmed and the user just logs in.

### Forgot password (`/forgot-password`) and Reset password (`/reset-password`)
- Public pages in the look of the login page. The login page links to Forgot password under the password field.
- Forgot password always answers "If this email is registered, you will receive a link shortly." Only two errors are shown: no connection, and `over_request_rate_limit` (counted per IP address, before Supabase looks up the account). `over_email_send_rate_limit` and every other error come back only for accounts that exist, so they must never be shown.
- The email template in Supabase links to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`. The token works only once and company mail scanners open every link, so Reset password first shows a short text and a "Continue" button (`reset.continue`). The token is used only in that click (`supabase.auth.verifyOtp`), never on load, in an effect or while rendering.
- After a successful check the page goes to `/reset-password` without the parameters (`replace`) and shows the form. An expired or used token shows "This link has expired or is not valid." With no connection or too many requests the token was not checked, so "Continue" stays and can be clicked again.
- `verifyOtp` with type `recovery` sends `PASSWORD_RECOVERY` (checked in supabase-js 2.120.0), so `lib/auth.jsx` needs nothing extra. The old link form (`#access_token=...&type=recovery`) still works through the same event.
- The checked link logs the user in. `recovery` in `useAuth()` is true from the `PASSWORD_RECOVERY` event until sign-out; the user's id is kept in `localStorage`, so a refresh or a new tab does not skip it. While it is true, `App.jsx` redirects every other page to `/reset-password`.
- The form on Reset password is shown only while `recovery` is true. Otherwise, when the address has no token: "This link has expired or is not valid." and "Request a new link". The password rule is the one from sign-up (at least 6 characters).
- After the change the user is signed out and sent to the login page with a message.
- This guard is only in the interface: the session from the link has the normal rights of that user, and RLS still applies.
- Supabase, Authentication > URL Configuration > Redirect URLs must contain `<site>/reset-password` for the live site and for `http://localhost:5180`.

### My use cases (`/my-use-cases`, built on feature/use-case-form)
- Lists only the logged-in user's own use cases: the query filters `.eq('user_id', user.id)`, because RLS lets a manager read every row. Newest first (`created_at desc`).
- Shows Title, AI tool (as "Other: <name>" when the tool is Other), Hours saved per week, Status and the manager comment (only if there is one). When the list is empty, the empty-state text points to the button at the top right.
- Exactly one create button, "+ New use case", at the top right, always visible. It is disabled while a form is open, so a click cannot discard typed text.
- A short preview of Problem sits under each title (no extra column): in the table one line in small muted text, cut with an ellipsis (`truncate`); on cards at most two lines (`line-clamp-2`). No hover tooltip. The table is `table-fixed`, so a long problem text never widens it or causes horizontal scrolling.
- `ProblemPreview` component: a small "Show more" button under the preview expands the full Problem text in the same row or card (line breaks kept with `whitespace-pre-line`, very long words wrap with `wrap-anywhere`); it then says "Show less". The button appears only when the preview is really cut off; this is re-measured with a `ResizeObserver` and on window resize. The button has `aria-expanded` and `aria-controls` and works with the keyboard (Tab, Enter / Space).
- One form for new and edit: Title (required, max 200), Problem it solves (required, textarea), AI tool (dropdown of the five allowed values; when "Other" is chosen a required "Which tool?" text field appears right below it, trimmed, max 50; any other tool saves `ai_tool_other` = null), Area (`AreaSelect`: areas grouped by department, pre-selected with the user's own area), Hours saved per week (number, 0 to 168).
- **Content lock:** "Edit" is shown only while the status is Idea (`isContentLocked`). After that a short note says that editing is closed and new information goes through comments. If the status changes while the form is open, the database refuses the save and the form explains why.
- **Delete** follows `canDelete(useCase, profile)` in `src/lib/statuses.js`: reviewer and admin in any status, everyone else only while the status is Idea. For them the note then also says that the use case can no longer be deleted; reviewer and admin get the note without that sentence. Editing stays locked for everyone.
- The delete request is an update of `deleted_at`. It filters by `id` and `deleted_at` is null; the one of an author also by `user_id` and status Idea. If an author gets 0 rows back the dialog says "This use case can no longer be deleted: it is already past the Idea status." and the list is loaded again.
- The form never sends `status` or `manager_comment`. New rows get `Idea` from the database default; the `protect_use_case_fields` trigger blocks any attempt to change them.
- Edit and delete also filter by `user_id`; if an edit gets 0 rows back the user sees "not found or not yours". RLS is the real protection.
- Delete always asks for confirmation first (`DeleteDialog` in `src/components/DeleteUseCase.jsx`, the same on Review). When the status is not Idea, the dialog also names the status. It always says that the use case is kept and that only a reviewer or admin can restore it. A double click sends one request (`ConfirmDialog`).
- Errors are shown in plain words through `friendlyError()` in `src/lib/useCases.js`.
- Wide screens (md, 768px and up): table. Narrow screens: one card per use case. While an existing use case is being edited it is hidden from the list below the form, and its comments are part of the edit form.
- Edit mode has exactly one "Save changes" and one "Cancel", at the very bottom. Order: the fields, the manager comment (read-only), an always visible empty field "Your comment (optional)" (`CommentField`, max 500 characters), the comments (`CommentList`), the buttons. There is no "Add comment" here and no nested form. "Save changes" saves the use case first and then, if the field is not empty, adds the comment to `use_case_comments`; then edit mode closes. If only the use case is saved, edit mode stays open, the message says so and the typed text stays. "Cancel" discards both. The form still never sends `status` or `manager_comment`.
- No database change was needed for this page.

### Comments under a use case (`CommentThread`, built on feature/comments)
- The same pattern in the "My use cases" list and in "Review" (edit mode in "My use cases" is different, see above). Closed: the manager comment with its date and time (`ManagerComment`, read-only, only when there is one), the "Add comment" button, and below it the comments from newest to oldest (sorted by `created_at` in `splitComments`). Open: the button is replaced by one field ("Your comment", max 500 characters) with exactly one "Save" button and "Cancel".
- Each comment shows the name, role, date and time. `formatDateTime` in `src/lib/useCases.js` always uses the 24-hour format and Europe/Skopje, e.g. "15 Dec 2026, 14:05".
- Only the newest 10 comments are shown; "+ Show earlier comments (N)" below the list opens all older ones.
- Old versions of the manager comment are stored as comments but are not shown in the thread and do not count toward the newest 10. `splitComments` in `src/lib/comments.js` finds them: written by a manager or higher (`isByManager`) and starting with "Previous manager comment (". `ManagerComment` shows them inside its box, under the current text, collapsed behind "Previous versions (N)", newest first, each with its old date and time and text in smaller grey text. The same on both pages and in edit mode.
- The comments come in the same query as the use cases (`use_case_comments(...)`), so the migration must be in the database before this code is deployed. New comments from other people appear after a page reload.
- `addComment` in `src/lib/comments.js` sends only `use_case_id` and `body` (trimmed). An empty comment is rejected. If saving fails the typed text stays in the field.
- In "My use cases" the text always goes to the thread, also when the user is a manager. In "Review" see the rules below.
- In the table the comments are a second row under the use case (one `<tbody>` per use case); on cards they are inside the card.
- The delete dialog says "together with its comments" when there are any.

### Review (`/review`, built on feature/manager-review)
- For managers and higher. Lists ALL use cases from all employees, newest first (`created_at desc`). Author, area and department names come through the foreign keys: `profiles!use_cases_user_id_fkey(full_name, role)` and `areas(name_en, department_id, departments(name_en))` in the same select.
- `reviewRights` in `ReviewPage.jsx` decides what is offered for each use case, following the database trigger. Reviewer and admin: all statuses. Manager: the current status and the allowed next ones, only for ideas of employees in their own departments (`manager_departments`). Otherwise there is a short note instead of the dropdown. Without the right to review there is no "Edit" on the manager comment, and "Add comment" always writes to the thread.
- Shows Author, Area and department (`formatArea`), Title, a Problem preview (`ProblemPreview`), AI tool (`formatAiTool`), Hours saved per week (`formatHours`), Status (`StatusBadge`) and the manager comment.
- "Delete" under the status is shown only to reviewer and admin, on every use case; a manager never gets it here. After a delete there is a message at the top and the list is loaded again; on an error the dialog stays open. The trigger `protect_use_case_fields` is the real protection.
- Two filters above the list: Status (All + the seven statuses) and Department (All + the `departments` table). Filtering happens in the browser on the loaded list. A count says "Showing X of Y"; when nothing matches there is a clear message and a "Clear filters" button.
- The Review column has only the Status dropdown, without a Save button. Choosing another status opens the comment field under that row and is only a draft until Save. A comment is then required: without it nothing is saved and the message is "Write a comment to change the status." Cancel restores the old status.
- The single Save stores the comment and the status (if it was changed). If `manager_comment` is NULL the text becomes `manager_comment`, in one update together with the status, so both are saved or none; the update has `.is('manager_comment', null)` so it never overwrites a comment another manager wrote in the meantime. Otherwise the text is added to `use_case_comments`.
- With an existing manager comment there are two requests, the status first and then the comment. If only the status is saved, the message says so, the typed text stays, and Save sends only the comment. The row stays visible until then even if it no longer matches the filters (`hasUnsavedComment`).
- "Edit" next to the manager comment (Review only, table and cards) opens the field in place of the comment, filled with the current text (max 500 characters), with one Save and Cancel. Only one field is open at a time: "Add comment" is hidden while editing, and "Edit" is hidden while the comment field is open.
- Saving an edited manager comment never loses the old text. First `Previous manager comment (<date and time>): <old text>` is added to `use_case_comments`; if that fails, `manager_comment` is not changed. Then the new text and the status (if it was changed) are saved in one update, which has `.eq('manager_comment_at', ...)` so it never overwrites an edit made by another manager in the meantime. If the second step fails, the message says what was saved, the typed text stays, and pressing Save again does not add the old text twice.
- The manager comment cannot be empty or removed on this page. If the text did not change, nothing is added to the comments; a status change together with an unchanged text is refused with "Change the comment to change the status."
- Updates send ONLY `status` and `manager_comment`; `manager_comment_at` comes back from the database. Errors are shown through `friendlyError()`. Nothing is shown as saved unless the database confirmed it.
- Wide screens (md, 768px and up): table with columns Author, Use case, Review; from lg (1024px) AI tool and Hours / week get their own columns, between 768 and 1024px they are shown in one line under the title. Narrow screens: one card per use case. No horizontal scrolling.
- `ManagerRoute` (`src/components/ManagerRoute.jsx`) sits inside `ProtectedRoute` and `AppLayout`. It waits for `loading` and the profile, then sends anyone below manager (`hasRole(profile, 'manager')` is false) to `/my-use-cases`. The "Review" link in the header is shown only to managers and higher.
- **The frontend check is only for comfort.** The real protection is in the database: the `use_cases_select_manager` / `use_cases_update_manager` policies (via `is_manager()`) and the `protect_use_case_fields` trigger. An employee who calls the API directly still cannot read other people's rows or change `status` / `manager_comment`.
- After login everyone still lands on `/my-use-cases`, managers included.
- No database change was needed for this page.

### Dashboard (`/dashboard`, built on feature/dashboard)
- For managers and higher (`ManagerRoute`, "Dashboard" link next to "Review"); the real protection is the `use_cases_select_manager` policy. Built with the `new-dashboard-card` skill (`.claude/skills/new-dashboard-card/SKILL.md`).
- `DashboardPage` loads `use_cases` (`status, hours_saved_per_week, ai_tool, area_id, areas(name_en, department_id)`) and the departments (`loadDepartments`) once; every card is computed in the browser by the pure functions in `src/lib/dashboard.js`. Loading, error (`friendlyError` + "Try again") and empty ("No use cases yet") are handled. No database change.
- Total hours saved per week: the sum of `hours_saved_per_week` for status In use only, as one big number.
- Use cases per status: the count for each of the seven `STATUSES`, with `StatusBadge` and a bar in the color of the status; a status with no records shows 0.
- Hours per week by department: a real table with every department (also with 0 h; the department of a use case comes from its area), a bar (gray = all statuses, red = the part in use), and the columns "In use" (adds up to the total hours card) and "All statuses", plus a Total row.
- Most used AI tools: the count per `ai_tool` (all statuses; "Other" is one group), most used first, ties in `AI_TOOLS` order; a tool with no records shows 0.

### Deleted (`/deleted`, built on feature/soft-delete)
- For reviewer and admin (`ReviewerRoute`, "Deleted" link shown only to them); everyone else goes back to `/my-use-cases`.
- Lists the deleted use cases, last deleted first, as cards on every width: title, author, area, the current status with a "Deleted" label, the problem, who deleted it ("Unknown" when that profile no longer exists) and when, the manager comment and the comments (read-only).
- "Restore" asks first (`ConfirmDialog` with `destructive={false}`), then shows "Use case restored." and loads the list again. On an error the dialog stays open.

### Managers (`/admin/managers`, built on feature/assign-managers)
- For admins only (`AdminRoute`, "Managers" link shown only to admins); everyone else goes back to `/my-use-cases`. The real protection is in the database.
- Lists every user with role Manager by name, each with a checkbox for every department (in `sort_order`). Users get the role in the SQL Editor; without any manager the page says so.
- Every change is saved right away: checking a box inserts a row, unchecking asks first (`ConfirmDialog`) and then deletes it. A box changes only after the database confirmed it. While a box is being saved it shows "Saving…" and ignores clicks. The result is shown under that manager.
- `ConfirmDialog` has an optional `busyLabel` ("Removing…"); without it the button says "Deleting…". `destructive={false}` gives a normal button without the bin icon.

## Local commands

```
npm install        # install dependencies
npm run dev        # start the dev server (http://localhost:5180)
npm run build      # production build into dist/
npm run preview    # serve the production build locally
npm run check:i18n # check the translation keys
```

Before `npm run dev`: copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`.

## Rules you must follow

### Security (enforced in the database, not the UI)
- Enable Row Level Security on every table. No table without RLS and explicit policies.
- In the app, check roles only with `hasRole(user, role)` ("at least"), and take statuses only from `src/lib/statuses.js`.
- Hiding a button is not security. Every permission must be enforced by RLS, a trigger or a database function.
- An employee may read, create, edit and delete only their own use cases; edit and delete only while the status is Idea. A deleted use case is hidden from them.
- No use case is ever really deleted through the API. Only reviewer and admin see and restore the deleted ones.
- Any author may delete their own use case only while the status is Idea. A manager may never delete someone else's. Only reviewer and admin may delete any use case.
- An employee must never be able to change `status` or `manager_comment`, even on their own rows. Use a trigger or database function; explain the options before writing one.
- No user may change their own `role`. New profiles always get `employee`. The other roles are set by hand in the Supabase SQL Editor.
- Managers and higher may read all use cases. On others' rows they may update only `status` and `manager_comment`, within the rules in "Current model".
- Only the owner of a use case and managers may read and add comments under it. Nobody may edit or delete a comment through the app. The author, role and time of a comment are always set by the database.
- Everyone, including signed-out visitors, may read `departments` and `areas` (for the sign-up dropdown). Signed-out visitors may read nothing else and write nothing.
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
- Every schema, trigger, policy or departments seed change is saved as SQL in `supabase/migrations/`, so the database can be rebuilt from the repository. The sample use cases for the dashboard are saved in `supabase/seed/sample_use_cases.sql`; it can be run again in the SQL Editor to restore the sample data.
- Show the plan for schema and RLS changes and wait for approval before writing them.

### Text and languages
- All text the user sees is in `src/i18n/en.js` and is read with `const { t } = useT()`: `t('common.save')`, `t('review.showing', { shown, total })`. Never write text directly in a component, also not in `aria-label`, `placeholder`, `title` or `alt`.
- Add a new key to `en.js` and `mk.js` together (`mk.js`: `''` until it is translated; an empty text shows the English one). Reuse the `common.` keys. Write the key in the code, not a variable. Run `npm run check:i18n` before a pull request.
- Functions in `src/lib` that return text take `t` as their last parameter (`friendlyError`, `formatHours`, `formatAiTool`, `addComment`, ...).
- Status, role and AI tool values in the database never change. Only their names are translated: `statusLabel(status, t)`, `role.<value>`, `toolLabel(tool, t)`.
- The language is always English for now. `LanguageProvider` keeps it in state for a later phase.

### Design (dark look; Würth mark and radar only on login and sign-up)
- Interface language: English.
- Dark look. All colors are tokens in `src/index.css` (`@theme`); never write a color in a component. Surfaces: `page` #131215 (with two soft corner glows), `card` #1A191D, `header` #1E1D20, `thead` #24222A, `field` #121114. Borders: `line` #3A363A, `field-line` #4A484B.
- Text: `heading` #FFFFFF for headings and values (every h1, h2, h3 and card title sets it explicitly), `body` #DEDEDE for supporting text. `bar` #959595 only for borders, bars and small decorations, never for text.
- Brand red `brand` #CC0000 (`brand-bright` #E01010, `brand-deep` #B00000) is **never a text color**: only buttons, the active menu tab, lines, glows and bars. Red-toned text uses `accent` #FF8A8A, which is also the focus ring.
- Shared classes in `src/index.css`: `card` (red glow), `card-gray`, `table-card`, `glass-card` (login and sign-up), `manager-comment`, `field`, `link`, `btn` with `btn-primary`, `btn-secondary`, `btn-delete-outline`, `btn-delete`, `btn-sm`. Buttons and inputs use the constants in `FormField.jsx`.
- `StatusBadge` always shows an icon and the text: every status has its own color and icon. `STATUS_STYLES` in `src/lib/statuses.js` is the only place that decides badge, bar and icon; the colors are tokens in `src/index.css`. Icons are inline SVG in `src/components/icons.jsx`, no icon package.
- Fonts: Space Grotesk (`font-display`) for headings and big numbers, Inter (`font-sans`) for everything else.
- The visible name is "AI Hub" (`app.name` in `en.js`). The official Würth mark `public/wurth-mark.png` appears only on login and sign-up, about 56px wide, without a frame or background: never redraw, recolor or edit it. The favicon is `public/favicon.svg`. There is no motto.
- Login and sign-up use `AuthLayout` (red glow at the top, the glass card in the middle, the thin radar behind it). `AuthHeading` is the top of the card: the Würth mark, the title and "Würth Macedonia", centered. With `prefers-reduced-motion` there is no animation or transition anywhere.
- Every password field uses `PasswordInput` (`src/components/PasswordInput.jsx`): hidden by default, an eye button inside the field shows / hides the text. The button is `type="button"` (never submits), has `aria-label` "Show password" / "Hide password", is reachable with Tab and is a 44px-wide tap target; the input has right padding so the button never covers the typed text. Right before submit the field switches back to `type="password"` so browser password managers keep working. It passes `readOnly` / `onFocus` through, so the login page still is not pre-filled on load.
- Inner pages use `AppLayout`: a dark header with the app name as plain white text (22px, weight 500, letter-spacing 0.5px, no mark or image), a thin vertical line (`field-line`, from `sm` up) and the tabs (inactive ones in `body`), that stays at the top while scrolling (`sticky top-0 z-40`, red bottom line), dark cards and tables, and a dark footer at the end of the page (not sticky). No radar animation on inner pages.
- Footer on every page: only "© Würth Macedonia" (`footer.copyright` in `en.js`), on the left from `sm` up: the "Powered by Netlify" badge (free plan, bottom right) would cover text on the right.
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
