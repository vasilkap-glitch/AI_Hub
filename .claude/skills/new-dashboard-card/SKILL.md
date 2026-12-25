---
name: new-dashboard-card
description: Use when adding one number or small chart (a "card") to the manager dashboard at /dashboard of AI Hub.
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
- Text: every text the user sees goes into `src/i18n/en.js`, in the `// Dashboard` group. Add the same key with an empty value to `src/i18n/mk.js` at the same time. Never write text directly in the component, also not in `aria-label`. Reuse the `common.` keys. The component reads the text with `const { t } = useT()`:

```jsx
// src/i18n/en.js:  'dashboard.myCardTitle': 'My card title',
// src/i18n/mk.js:  'dashboard.myCardTitle': '',

import { useT } from '../../i18n'

export default function MyCard({ useCases, loading }) {
  const { t } = useT()
  // ...
  <h2 id="card-my-card" className="font-display text-lg font-bold text-heading">
    {t('dashboard.myCardTitle')}
  </h2>
```

## 3. Data rules
- The page loads `use_cases` once: `.select('status, hours_saved_per_week, ai_tool, area_id, areas(name_en, department_id)').is('deleted_at', null)`, so deleted use cases never count. Every card is computed from that list in the browser.
- Cards grouped by department also need the departments with no records, so the page loads them once with `loadDepartments()` (`src/lib/areas.js`), as ReviewPage does. The department of a use case is `areas.department_id`. This reads an existing table; it is not a new database object.
- No new tables, views, functions, policies or migrations. Never touch `supabase/`.
- For managers and higher, via `ManagerRoute`. That is comfort only; the real protection is the RLS policy `use_cases_select_manager` (`is_manager()`).
- Hours: count only status `'In use'` when the card says so. Every card's subtitle states which statuses are counted, e.g. "Hours saved per week · status In use".
- `hours_saved_per_week` may arrive as a string: sum with `Number(...)`.
- Statuses come from `STATUSES` (`src/lib/statuses.js`) and tools from `AI_TOOLS` (`src/lib/useCases.js`). Never type them again. Group by `ai_tool` only; `ai_tool_other` rows count under "Other".
- Show hours with `formatHours(value, t)` and the name of a tool with `toolLabel(tool, t)`.
- Every group appears even with no records, showing 0: build the groups from `STATUSES`, `AI_TOOLS` or the departments list, not from the data.

## 4. Look
- Card: `card p-4 sm:p-5` (red glow) or `card-gray p-4 sm:p-5` (gray glow). The classes and all colors are in `src/index.css`.
- Title: `font-display text-lg font-bold text-heading`. Subtitle: `text-sm text-body`. Labels: `text-xs font-semibold uppercase tracking-wider text-body`.
- Big number: `font-display text-4xl font-bold text-heading`.
- Bars are plain `div`s, no chart library:
  - Track `h-2 rounded-full bg-white/10`, fill `h-full rounded-full bg-bar` (gray; `bg-brand-bright` only for In use) with `style={{ width: pct + '%' }}`.
  - The value is always written as text next to the bar in `text-heading`. The bar is decoration only.
- Show statuses with `<StatusBadge status=... />`; a bar for a status uses `STATUS_STYLES[status].bar`.
- WCAG AA: text only in `heading`, `body` or `accent`. Red (`brand`) and `bar` are never text colors. Check any new color pair before using it.
- Must work at 1366, 768 and 375 px with no horizontal scrolling:
  - Labels use `min-w-0 break-words`.
  - Bar rows use `grid grid-cols-[minmax(0,8rem)_1fr_auto] gap-2` (`11.5rem` when the label is a `StatusBadge`).

## 5. States every card handles
- Loading: `<p className="text-body">{t('common.loading')}</p>`, while the page is still loading.
- Error: the page shows `friendlyError(error, t('action.loadDashboard'), t)` in `ErrorMessage`, with a "Try again" button (`t('common.tryAgain')`, the same pattern as ReviewPage).
- Empty: when the list has no records, the card says "No use cases yet" (`t('common.noUseCases')`) in `text-body`, never a blank box or NaN.

## 6. Finishing a card
1. Run `npm.cmd run build`. It must end with `built`; fix every error.
2. Run `npm.cmd run check:i18n` before the pull request. It must end with `OK`; fix every missing, unused or duplicate key.
3. Add one sentence about the card to the `### Dashboard (/dashboard, built on feature/dashboard)` section under Pages in `CLAUDE.md`. Create the section with the first card.
4. Check the number by hand on `/review`:
   - Set the Status filter (e.g. In use) and the Department filter as the card's subtitle says.
   - Compare "Showing X of Y" with the card's count.
   - Add up the Hours / week column of the visible rows and compare it with the card's hours.
   - For a group with 0, the filter must show "Nothing matches these filters".
