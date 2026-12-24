---
name: new-dashboard-card
description: Use when adding one number or small chart (a "card") to the manager dashboard at /dashboard of the AI Use-Case Tracker.
---

# New dashboard card

## 1. When to use it
- Adding one card to `/dashboard`: a single number (e.g. total hours saved per week) or a small bar chart (e.g. hours by AI tool, use cases by status, by department).
- Not for changes to My use cases or Review, and not for anything that needs a database change.

## 2. Where things live
- Page: `src/pages/DashboardPage.jsx` (created with the first card). It loads the data, handles loading / error, and lays the cards out in a grid: `grid gap-4 md:grid-cols-2`.
- First card only: add `<Route path="/dashboard" ...>` inside the existing `<Route element={<ManagerRoute />}>` in `src/App.jsx`, and a "Dashboard" `NavLink` in `src/components/AppLayout.jsx` next to "Review", inside the same `hasRole(profile, 'manager')` check.
- One component per card: `src/components/dashboard/<Name>Card.jsx`. It receives the already-loaded list as a prop and never calls Supabase.
- Aggregation: `src/lib/dashboard.js`, pure functions `(useCases) => number | [{ label, value }]`. No React, no Supabase, no formatting inside, so each one can be checked by hand on a small list.

## 3. Data rules
- The page loads `use_cases` once: `.select('status, hours_saved_per_week, ai_tool, area_id, areas(name_en, department_id)')`. Every card is computed from that list in the browser.
- Cards grouped by department also need the departments with no records, so the page loads them once with `loadDepartments()` (`src/lib/areas.js`), as ReviewPage does. The department of a use case is `areas.department_id`. This reads an existing table; it is not a new database object.
- No new tables, views, functions, policies or migrations. Never touch `supabase/`.
- For managers and higher, via `ManagerRoute`. That is comfort only; the real protection is the RLS policy `use_cases_select_manager` (`is_manager()`).
- Hours: count only status `'In use'` when the card says so. Every card's subtitle states which statuses are counted, e.g. "Hours saved per week · status In use".
- `hours_saved_per_week` may arrive as a string: sum with `Number(...)`.
- Statuses come from `STATUSES` (`src/lib/statuses.js`) and tools from `AI_TOOLS` (`src/lib/useCases.js`). Never type them again. Group by `ai_tool` only; `ai_tool_other` rows count under "Other".
- Show hours with `formatHours()`.
- Every group appears even with no records, showing 0: build the groups from `STATUSES`, `AI_TOOLS` or the departments list, not from the data.

## 4. Look
- Card: `rounded-2xl border-t-4 border-gold bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5`, the same as the Review cards.
- Title: `font-display text-lg font-bold text-ink`. Subtitle: `text-sm text-muted`. Labels: `text-xs font-semibold uppercase tracking-wider text-gold-text`.
- Big number: `font-display text-4xl font-bold text-ink`.
- Bars are plain `div`s, no chart library:
  - Track `h-2 rounded-full bg-paper`, fill `h-full rounded-full bg-gold` with `style={{ width: pct + '%' }}`.
  - The value is always written as text next to the bar in `text-ink`. The bar is decoration only (gold on white is 2.1:1).
- Show statuses with `<StatusBadge status=... />`.
- WCAG AA: text only in `ink`, `muted` or `gold-text` on white or `paper`. Check any new color pair before using it.
- Must work at 1366, 768 and 375 px with no horizontal scrolling:
  - Labels use `min-w-0 break-words`.
  - Bar rows use `grid grid-cols-[minmax(0,8rem)_1fr_auto] gap-2` (`9.5rem` when the label is a `StatusBadge`).

## 5. States every card handles
- Loading: `<p className="text-muted">Loading…</p>`, while the page is still loading.
- Error: the page shows `friendlyError(error, 'load the dashboard')` in `ErrorMessage`, with a "Try again" button (the same pattern as ReviewPage).
- Empty: when the list has no records, the card says "No use cases yet" in `text-muted`, never a blank box or NaN.

## 6. Finishing a card
1. Run `npm.cmd run build`. It must end with `built`; fix every error.
2. Add one sentence about the card to the `### Dashboard (/dashboard, built on feature/dashboard)` section under Pages in `CLAUDE.md`. Create the section with the first card.
3. Check the number by hand on `/review`:
   - Set the Status filter (e.g. In use) and the Department filter as the card's subtitle says.
   - Compare "Showing X of Y" with the card's count.
   - Add up the Hours / week column of the visible rows and compare it with the card's hours.
   - For a group with 0, the filter must show "Nothing matches these filters".
