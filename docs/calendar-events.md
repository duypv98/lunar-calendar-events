# How User Calendar Events Are Displayed

## Overview

`lunar-calendar-events` is a small Next.js 15 (Pages Router) app that shows a logged-in user's personal events on a month/week/day calendar, with the Vietnamese lunar date printed under every solar date. Events can be fixed one-off events, or yearly recurring events anchored to a **solar** date (e.g. a birthday on 05/03) or a **lunar** date (e.g. a death anniversary — *ngày giỗ* — on 15/6 âm lịch).

The data flow is: Postgres `events` table, then `EventService.getList` (a coarse SQL pre-filter), then the `GET /api/events` route, then `apiGetEvents` on the client, then `MainCalendar`, which turns each stored event into one or more concrete `{ title, start, end }` occurrences and hands them to `react-big-calendar`. Lunar-to-solar conversion uses `@nghiavuive/lunar_date_vi` on both the server and the client.

## Project Structure

```
pages/
  _app.tsx                  SessionProvider (next-auth), Nunito font, Sonner Toaster
  index.tsx                 Login gate: LoadingPage / LoginForm / Header + MainCalendar
  api/auth/[...nextauth].ts Credentials login, JWT session carrying user.id
  api/events.ts             GET /api/events?startDate&endDate (auth required)
components/
  MainCalendar.tsx          Fetch + recurring expansion + lunar date cell rendering
  Header.tsx, LoginForm.tsx, LoadingPage.tsx, LoadingIcon.tsx
apis/event.api.ts           Client wrapper: apiGetEvents()
lib/
  db.ts                     Shared pg Pool (cached on global for hot reload)
  services/event.ts         EventService.getList — the SQL query
  services/auth.ts          AuthService.login (bcrypt)
models/Event.ts, User.ts    TypeScript shapes + EventRecurringType enum
migrations/*.js             node-pg-migrate schema (run via migrate.sh)
utils/fetcher.ts            axios wrapper (get/post/put/patch/del)
utils/nextApi.ts            createHandler/APIHandler method router, ParseQuery helpers
```

There is no UI or API for creating, editing or deleting events yet. Rows are inserted directly in the database.

## Key Concepts

### Event structure (`events` table / `models/Event.ts`)

The schema is built up by four migrations: the `events` table, then `leap_month`, then `users` plus `events.user_id`, then `is_lunar`.

| Column | Type | Meaning |
|---|---|---|
| `id` | serial | Primary key |
| `user_id` | int, FK → `users.id`, nullable | Owner of the event |
| `title` | text, not null | The only field shown on the calendar |
| `description` | text | Stored, not displayed |
| `location` | text | In the DB but **missing from the `Event` model** |
| `start_time` / `end_time` | bigint (epoch ms) | Absolute start/end of a one-off event |
| `start_time_str` / `end_time_str` | varchar | Time of day for recurring events, e.g. `"08:00"` |
| `recurring_type` | int | `0` None, `1` Daily, `2` Weekly, `3` Monthly, `4` Yearly (`EventRecurringType`) |
| `recurring_dow` | int | Day of week (0 = Sunday). Defined, but unused |
| `recurring_date` | int | Day of month (solar or lunar, depending on `is_lunar`) |
| `recurring_month` | int | Month of year (solar or lunar, depending on `is_lunar`) |
| `is_lunar` | bool, default false | `recurring_date`/`recurring_month` are lunar |
| `leap_month` | bool, default false | The lunar month is the leap month (*tháng nhuận*) |
| `deleted_at` | bigint | Soft-delete timestamp. **Currently ignored by the query** |

### Lunar event configuration

There are two ways to configure an event. What separates them is whether `start_time`/`end_time` are set:

**1. One-off event.** Set `start_time` and `end_time` (epoch ms). Every other recurring field is ignored.

```sql
INSERT INTO events (user_id, title, start_time, end_time)
VALUES (1, 'Team dinner', 1767261600000, 1767268800000);
```

**2. Yearly recurring event.** Leave `start_time`/`end_time` **NULL**, set `recurring_type = 4`, and give the day plus the time-of-day strings.

| Kind | `is_lunar` | `recurring_month` / `recurring_date` | `leap_month` |
|---|---|---|---|
| Solar yearly (birthday 05/03) | `false` | solar month / day | ignored |
| Lunar yearly (giỗ 15/6 âm) | `true` | lunar month / day | `false` |
| Lunar yearly in leap month (15/6 nhuận) | `true` | lunar month / day | `true` |

```sql
-- Lunar anniversary on 15/6 (lunar), all day-ish
INSERT INTO events (user_id, title, recurring_type, is_lunar,
                    recurring_month, recurring_date, start_time_str, end_time_str)
VALUES (1, 'Giỗ ông', 4, true, 6, 15, '08:00', '20:00');
```

`start_time_str`/`end_time_str` must be set. They're concatenated into a date string, and `null` produces an Invalid Date (see Gotchas).

### Lunar library (`@nghiavuive/lunar_date_vi`)

- `new SolarDate(date).toLunarDate().get()` returns `{ day, month, year, leap_month, ... }`. It's used to find which lunar months/years a range covers and to label calendar cells.
- `new LunarDate({ year, month, day, leap_month }); ld.init(); ld.toSolarDate().get()` returns the solar `{ day, month, year }`. It's used to place lunar recurring events.

## How It Works

### 1. Auth gate

`pages/index.tsx` reads `useSession()`. It shows `LoadingPage` while the session loads, `LoginForm` if there is no user, and otherwise `Header` plus `MainCalendar`. `[...nextauth].ts` uses a Credentials provider backed by `AuthService.login` (bcrypt compare against `users.password`) and copies `user.id` into the JWT and the session, so both client and server can read `session.user.id`.

### 2. Visible range drives fetching (`MainCalendar`)

`range` state starts as the current month's start and end. `react-big-calendar`'s `onRangeChange` replaces it whenever the user navigates or switches views. A month view yields `{ start, end }` covering the whole visible grid, and a week view yields an array of dates. Before setting the new range, the previous in-flight request is aborted through `getEventController`.

A `useEffect` keyed on `[status, userId, range]` calls `apiGetEvents({ startDate, endDate, signal })` with epoch-ms bounds and stores the result in `events` (wrapped in `startTransition`).

Two memos are derived from `range` by enumerating every day in it:
- `lunarYears` is the unique lunar years touched by the range. A January view usually belongs to the *previous* lunar year until Tết.
- `years` is the unique solar years touched by the range.

### 3. Server pre-filter (`GET /api/events` → `EventService.getList`)

The route checks the session (401 if there's none), parses `startDate`/`endDate` with `ParseQuery.num`, and calls `EventService.getList`. The service:

1. Returns `[]` if any argument is missing or `startDate > endDate`.
2. Snaps the bounds to start-of-day and end-of-day in the **server's** timezone, then enumerates every day between them.
3. Collects `solarMonths` (the unique solar months in the range) and `lunarMonths` (the unique lunar months, via `SolarDate → toLunarDate`).
4. Runs a single query:

```sql
SELECT * FROM events
WHERE user_id = $1
AND (
  (start_time >= $start AND start_time < $end)               -- one-off events starting in range
  OR (recurring_type = 4 AND (
        (recurring_month = ANY($solarMonths) AND is_lunar = false)
     OR (recurring_month = ANY($lunarMonths) AND is_lunar = true)))
)
```

This is a **coarse filter by month only**. The exact day isn't checked, and neither is `leap_month` or the year. Raw rows are returned as JSON.

### 4. Client expansion into occurrences

In the `events` prop, `MainCalendar` `flatMap`s each row:

- **Has `start_time` and `end_time`**: one occurrence, `new Date(start_time)` to `new Date(end_time)`.
- **Missing either, and `recurring_type === Yearly`**:
  - `is_lunar = true`: for **each** year in `lunarYears`, build `LunarDate({ year, month: recurring_month, day: recurring_date, leap_month })`, convert it to solar, and create `moment("Y-M-D " + start_time_str)` / `moment("Y-M-D " + end_time_str)`.
  - `is_lunar = false`: for each year in `years`, `moment("Y-" + recurring_month + "-" + recurring_date + " " + start_time_str)` and the matching end.
- **Anything else** (Daily/Weekly/Monthly, or a non-recurring row with no times) becomes `null` and is filtered out.

Only `title`, `start` and `end` reach `react-big-calendar`. Occurrences that fall outside the visible grid are generated anyway, and the calendar ignores them.

### 5. Lunar date labels on each cell

The `components.dateCellWrapper` override renders the default cell, then:
- converts the cell's solar date to lunar;
- shows just the lunar day (`15`), or `day/month` (`1/6`) on the first day of a lunar month and on the first column of week view;
- appends ` (nhuận)` when that lunar month is a leap month;
- in month view, also draws the vertical grid border, positioned absolutely at `100% / 7 * index`.

## Where Things Live

- `components/MainCalendar.tsx` holds nearly all display logic: range state, fetching, recurring expansion, and lunar cell labels.
- `lib/services/event.ts` holds the only event query.
- `pages/api/events.ts` is the auth check plus query-param parsing.
- `models/Event.ts` contains the event shape and the `EventRecurringType` enum.
- `migrations/` is the source of truth for the DB schema. Apply it with `./migrate.sh`, which reads `.env.development.local`.

## Gotchas

These are current behaviours worth knowing before changing the feature. They're documented here, not fixed.

1. **Recurring events need `start_time`/`end_time` set to NULL.** If a yearly row also has `start_time` set, it's rendered once as a one-off event, and the server only returns it when that timestamp falls in range.
2. **Only Yearly recurrence works.** `recurring_type` 1–3 and `recurring_dow` exist in the schema and the enum, but neither the SQL nor the client handles them.
3. **Soft-deleted events still show.** The query never checks `deleted_at IS NULL`.
4. **Multi-day one-off events can disappear.** The SQL only matches `start_time` inside the range, so an event that started before the visible range and ends inside it isn't returned.
5. **`leap_month = true` falls back silently.** In a year without that leap month, the library returns the *regular* month's date. Verified: `LunarDate(2026, 6, 15, leap=true)` gives 28/07/2026, the same as non-leap. Conversely, a non-leap event shows only in the regular month of a leap year, never in the leap month.
6. **The month filter is shared across lunar years.** The server filters lunar events by month number only, and the client then generates an occurrence for every lunar year in the range. This is harmless because out-of-range occurrences aren't drawn, but every lunar row in a matching month is fetched.
7. **Server timezone affects the month filter.** The bounds are epoch ms from the browser, but `startOf("day")` and the month calculations run in the server's timezone. Near month boundaries, a server in UTC and a browser in UTC+7 can disagree.
8. **Date strings are non-ISO.** `moment("2026-6-5 08:00")` isn't ISO 8601, so moment falls back to `new Date()` parsing with a deprecation warning. A `null` `start_time_str` produces an Invalid Date. Solar 29/02 yearly events are invalid in non-leap years.
9. **Aborted requests aren't caught.** `onRangeChange` aborts the previous request, and `fetcher.request` rethrows the resulting `CanceledError`. `apiGetEvents` and the effect have no `.catch`, so it surfaces as an unhandled promise rejection. The effect also has no cleanup function.
10. **Some fields aren't displayed.** `description` is never shown, `location` isn't in the model, and `MainCalendar.tsx` has unused imports (`title` from `process`, `useOptimistic`).
11. **Days are enumerated in loops.** Both the client memos and the server enumerate every day in the range and run a lunar conversion per day. That's cheap for a month or week view, but it scales linearly if larger ranges such as agenda or custom views are ever added.
