# How User Calendar Events Are Displayed

## Overview

`lunar-calendar-events` is a small Next.js 15 (Pages Router) app that shows a logged-in user's personal events on a month/week/day calendar, with the Vietnamese lunar date printed under every solar date. Events can be fixed one-off events, or yearly recurring events anchored to a **solar** date (e.g. a birthday on 05/03) or a **lunar** date (e.g. a death anniversary — *ngày giỗ* — on 15/6 âm lịch).

The data flow is: Postgres `events` table, then `EventService.getList` (a coarse SQL pre-filter), then the `GET /api/events` route, then `apiGetEvents` on the client, then `MainCalendar`, which uses `expandEvents` to turn each stored event into one or more concrete `{ title, start, end, allDay, resource }` occurrences and hands them to `react-big-calendar`. Lunar-to-solar conversion uses `@nghiavuive/lunar_date_vi` on both the server and the client.

## Project Structure

```
pages/
  _app.tsx                  SessionProvider (next-auth), Nunito font, Sonner Toaster
  index.tsx                 Login gate: LoadingPage / LoginForm / Header + MainCalendar
  api/auth/[...nextauth].ts Credentials login, JWT session carrying user.id
  api/events.ts             GET /api/events?startDate&endDate, POST /api/events (auth required)
  api/events/[id].ts        PATCH / DELETE /api/events/:id (auth required, owner only)
components/
  MainCalendar.tsx          Fetch (visible range + selected day), selected date, category filters, react-big-calendar props/components
  CalendarSidebar.tsx       Selected day's solar/lunar date and events, category filter checkboxes
  CalendarToolbar.tsx       react-big-calendar toolbar: title, prev/today/next, view tabs, "Thêm sự kiện"
  ui/                       shadcn/ui components
  Header.tsx, LoginForm.tsx, LoadingPage.tsx, LoadingIcon.tsx
apis/event.api.ts           Client wrapper: apiGetEvents()
lib/
  db.ts                     Shared pg Pool (cached on global for hot reload)
  services/event.ts         EventService.getList / validate / create / update
  services/auth.ts          AuthService.login (bcrypt)
  session.ts                getSessionUserId(req, res) — server-only session helper
models/Event.ts, User.ts    TypeScript shapes + EventRecurringType/EventCategory enums, EVENT_CATEGORIES styles
migrations/*.js             node-pg-migrate schema (run via migrate.sh)
utils/expandEvents.ts       Stored events → calendar occurrences (one-off + yearly solar/lunar)
utils/fetcher.ts            axios wrapper (get/post/put/patch/del)
utils/nextApi.ts            createHandler/APIHandler method router, ParseQuery helpers
```

Events can be created (`POST /api/events`), edited (`PATCH /api/events/:id`) and soft-deleted (`DELETE /api/events/:id`).

## Key Concepts

### Event structure (`events` table / `models/Event.ts`)

The schema is built up by five migrations: the `events` table, then `leap_month`, then `users` plus `events.user_id`, then `is_lunar`, then `category`.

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
| `category` | varchar(32), nullable | `death_anniversary`, `birthday`, `family`, `work` or `holiday` (`EventCategory`). Drives the colour and the sidebar filter. `NULL` (or an unknown value) shows in grey and is never filtered out |
| `deleted_at` | bigint | Soft-delete timestamp (epoch ms), set by `DELETE`. Rows with it set are excluded from every query |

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

### 3b. Creating and editing (`POST /api/events`, `PATCH /api/events/:id`)

Both routes read the user id from the next-auth session through `getSessionUserId` (`lib/session.ts`). It lives outside `utils/nextApi.ts` because that file is also imported by client code. Both routes take the same JSON body, which is normalized by `EventService.validate` into an `EventInput` (`models/Event.ts`):

```ts
{
  title: string; description: string | null; category: EventCategory | null;
  recurring_type: 0 | 4;
  start_time: number | null; end_time: number | null;          // epoch ms, one-off
  start_time_str: string | null; end_time_str: string | null;  // "HH:mm", yearly
  recurring_month: number | null; recurring_date: number | null;
  is_lunar: boolean; leap_month: boolean;
}
```

Validation rules (the first failure returns `400 { error }` with a Vietnamese message):
- `title` is required, trimmed, and at most 255 characters. `description` must be a string or null. Blank descriptions are stored as `NULL`.
- `category` must be an `EventCategory` value or null.
- `recurring_type` must be `0` (one-off) or `4` (yearly). Daily, weekly and monthly are rejected because the calendar can't show them.
- **One-off (`0`):** `start_time` and `end_time` must be numbers with `start_time < end_time`. The recurring fields and the `*_str` times are forced to `NULL`, and `is_lunar`/`leap_month` to `false`.
- **Yearly (`4`):** `recurring_month` must be an integer from 1 to 12. `recurring_date` must be 1–31, or 1–30 when `is_lunar` is true. `start_time_str`/`end_time_str` must match `HH:mm` with start before end. `start_time`/`end_time` are forced to `NULL`, and `leap_month` is only kept when `is_lunar` is true.

Ownership:
- `POST` runs `INSERT ... RETURNING *` with `user_id` taken **from the session**. Any `user_id` in the body is ignored.
- `PATCH` runs `UPDATE events SET ... WHERE id = $id AND user_id = $sessionUser AND deleted_at IS NULL RETURNING *`. When no row comes back, the event either doesn't exist or belongs to another user, and the route returns 404 in both cases so other users' ids aren't revealed. It overwrites all `EventInput` columns and never changes `user_id`.
- `DELETE` is a soft delete: `UPDATE events SET deleted_at = now WHERE id = $id AND user_id = $sessionUser AND deleted_at IS NULL RETURNING id`. Ownership is checked the same way as `PATCH`, and deleting an already-deleted event returns 404. In the UI, "Xóa" in the edit dialog asks for confirmation in an `AlertDialog` before calling it.

| Status | POST `/api/events` | PATCH `/api/events/:id` | DELETE `/api/events/:id` |
|---|---|---|---|
| 200 | The created `events` row | The updated `events` row | `{ id }` |
| 400 | Invalid body | Invalid id (non-numeric or ≤ 0) or invalid body | Invalid id |
| 401 | No session | No session | No session |
| 404 | — | Not found, soft-deleted, or not owned by the user | Not found, already deleted, or not owned by the user |

Successes use status 200 (not 201) because `utils/fetcher` treats any other status as an error.

### 4. Client expansion into occurrences

`expandEvents(events, { years, lunarYears })` in `utils/expandEvents.ts` `flatMap`s each row:

- **Has `start_time` and `end_time`**: one occurrence, `new Date(Number(start_time))` to `new Date(Number(end_time))`. `pg` returns `bigint` columns as strings, hence the `Number()`.
- **Missing either, and `recurring_type === Yearly`**:
  - `is_lunar = true`: for **each** year in `lunarYears`, build `LunarDate({ year, month: recurring_month, day: recurring_date, leap_month })`, convert it to solar, and create `moment("Y-M-D " + start_time_str)` / `moment("Y-M-D " + end_time_str)`.
  - `is_lunar = false`: for each year in `years`, `moment("Y-" + recurring_month + "-" + recurring_date + " " + start_time_str)` and the matching end.
- **Anything else** (Daily/Weekly/Monthly, or a non-recurring row with no times) becomes `null` and is filtered out.

Each occurrence is `{ title, start, end, allDay, resource }`, where `resource` is the stored row and `allDay` is true when the occurrence starts at 00:00 and lasts to 23:59 or later. Occurrences that fall outside the visible grid are generated anyway, and the calendar ignores them. `MainCalendar` then drops occurrences whose category is unchecked in the sidebar.

`MainCalendar` keeps a `selectedDate` (today on load). The calendar is `selectable`, so clicking a day cell (or a time slot in week/day view) sets `selectedDate` through `onSelectSlot`, and "Hôm nay" resets it to today. Clicking the day number still drills down to the day view. Navigating months leaves the selection alone.

A second request fetches the selected day's events (start to end of that day). These are expanded with that day's solar and lunar year, filtered to occurrences that overlap it, and listed in `CalendarSidebar` (all-day first, then by start time) together with the selected day's solar date, lunar date and Can Chi name.

### 5. Rendering (`react-big-calendar` props and components)

- Views are month, week, day and agenda (`Danh sách`). `CalendarToolbar` replaces the default toolbar and switches views with shadcn `Tabs`.
- `formats.weekdayFormat` gives `T2`…`T7` and `CN`. `messages` are Vietnamese, with `showMore` rendered as `+n sự kiện`; `popup` opens the overflow list in place.
- `eventPropGetter` applies `EVENT_CATEGORIES[category].className` (skipped in agenda view, where `components.agenda.event` draws a coloured dot instead). These classes use Tailwind's `!` modifier, because the unlayered `react-big-calendar.css` would otherwise beat layered utilities.
- `components.month.event` prefixes non-all-day events with their start time (`9h`, `14h30`).
- `dayPropGetter` tints the selected day's cell/column and gives it a blue inset border. Today is marked separately by the dark circle in the date header.
- `components.month.dateHeader` puts the solar day on the left (red on Sundays, white in a dark circle for today) and the lunar day on the right: `15`, or `1/11` on lunar day 1, red on lunar days 1 and 15, with ` (nhuận)` for leap months.
- `components.week.header` shows `T3 22` with the lunar day under it (`day/month` on Mondays and lunar day 1).
- Calendar styling overrides (borders, off-range background, chips, header row) live in `styles/_global.scss`.

### 6. User profile (`GET`/`PATCH /api/users/me`)

- `users` has `name` and a nullable `discord_id varchar(32)`. Discord IDs are validated as 17–20 digit snowflakes (empty means `null`), and names must be non-empty and at most 100 characters.
- The endpoint takes no id: `getSessionUserId` identifies the user from the session token, so each user can only read and update their own profile (`401` without a session, `400` on validation errors). Responses never include `password`.
- `components/ProfileDialog.tsx` opens from the avatar menu ("Thông tin cá nhân") in `Header`. After saving it calls next-auth's `update({ name })`; the `jwt` callback copies the name into the token on `trigger === "update"`, so the header shows the new name without signing in again.
- "Gửi tin nhắn thử" calls `POST /api/users/me/discord-test`, which DMs the user's saved `discord_id` (never an ID from the request) through the bot. `lib/discord.ts` uses discord.js `REST` with `DISCORD_APP_TOKEN` (no gateway login): it opens a DM channel and then posts the message. The button is disabled until the typed ID matches the saved one. Discord errors 50007 (bot cannot DM the user) and 10013/50033 (unknown user) become 400 responses with a Vietnamese message. The bot can only DM users who share a server with it, or who have installed the app, and who allow DMs.

### 7. Discord reminders (`event_reminders`, `lib/reminders/`)

- Each event has up to 5 reminders (`MAX_EVENT_REMINDERS`) in `event_reminders`, which cascade-delete with the event. There are three types: `before` (`offset_minutes`, from 1 minute to 7 days before the start), `day_before` (`time_str` HH:mm on the previous day) and `same_day` (`time_str` HH:mm on the event's day).
- Reminders are sent and saved with the event. `POST`/`PATCH /api/events` validate `reminders` and replace them in the same transaction as the event row, and `GET` returns them through a `json_agg` subquery (`REMINDERS_SELECT`). The form section is in `EventFormDialog` ("Nhắc nhở"). Replacing reminders gives them new ids.
- The scheduler runs only when `CRON_ENABLED=true`. `instrumentation.ts` then calls `startReminderCron()` once per Node.js process.
  - `lib/reminders/cron.ts` uses node-cron in `TZ` (default `Asia/Ho_Chi_Minh`). It runs a sync on startup for the rest of the day, a daily scan at 00:00 for the whole day, and a re-sync every 5 minutes so edits made through the web instances are picked up.
  - `syncReminders` (`lib/reminders/scheduler.ts`) creates one node-schedule job per reminder occurrence, keyed `reminderId:occurrenceStart`. It cancels jobs that are no longer due, for example after an edit or delete. Reminders whose time passed less than 1 minute ago fire immediately; older ones are skipped.
  - `computeDueReminders` (`lib/reminders/compute.ts`) expands occurrences with `expandEvents`. It only includes events that aren't deleted and whose owner has a `discord_id`.
- When a job fires, it recomputes that event's reminders from the DB first, so stale jobs for edited or deleted events do nothing. It then inserts into `reminder_logs`, whose unique key is `(reminder_id, occurrence_start)`, and sends only if the insert succeeded. A reminder is therefore sent at most once, even across restarts. Discord failures are stored in `reminder_logs.error`.
- `lib/reminders/message.ts` formats the DM with the title, time, date (solar and lunar), category and description. It's sent with `sendDirectMessage` from `lib/discord.ts`.
- Deployment: `build.sh` builds the `Dockerfile` image and pushes `27.71.230.215:5000/duypv98/lunar-calendar-events:latest`. The image bakes in `.env.production.local` and defaults to `CRON_ENABLED=false`. Run web pods as they are, and run exactly one pod with `CRON_ENABLED=true`. Multiple cron pods wouldn't double-send, thanks to `reminder_logs`, but they would duplicate the work. Run migrations separately (`yarn migrate up` works inside the image).

## Where Things Live

- `components/MainCalendar.tsx` holds range/view/filter state, both fetches, and the `react-big-calendar` configuration including lunar cell labels.
- `components/CalendarSidebar.tsx` and `components/CalendarToolbar.tsx` are presentational.
- `utils/expandEvents.ts` holds the recurring expansion.
- `lib/services/event.ts` holds the event query plus create/update validation and SQL.
- `pages/api/events.ts` and `pages/api/events/[id].ts` handle the auth check, parse the query and body, and map service results to status codes.
- `lib/services/user.ts` and `pages/api/users/me.ts` hold the profile validation, SQL and endpoint.
- `models/Event.ts` contains the event shape, the `EventRecurringType` and `EventCategory` enums, and `EVENT_CATEGORIES` (labels and colour classes).
- `migrations/` is the source of truth for the DB schema. Apply it with `./migrate.sh`, which reads `.env.development.local`.

## Gotchas

These are current behaviours worth knowing before changing the feature. They're documented here, not fixed.

1. **Recurring events need `start_time`/`end_time` set to NULL.** If a yearly row also has `start_time` set, it's rendered once as a one-off event, and the server only returns it when that timestamp falls in range.
2. **Only Yearly recurrence works.** `recurring_type` 1–3 and `recurring_dow` exist in the schema and the enum, but neither the SQL nor the client handles them.
3. **Multi-day one-off events can disappear.** The SQL only matches `start_time` inside the range, so an event that started before the visible range and ends inside it isn't returned.
4. **`leap_month = true` falls back silently.** In a year without that leap month, the library returns the *regular* month's date. Verified: `LunarDate(2026, 6, 15, leap=true)` gives 28/07/2026, the same as non-leap. Conversely, a non-leap event shows only in the regular month of a leap year, never in the leap month.
5. **The month filter is shared across lunar years.** The server filters lunar events by month number only, and the client then generates an occurrence for every lunar year in the range. This is harmless because out-of-range occurrences aren't drawn, but every lunar row in a matching month is fetched.
6. **Server timezone affects the month filter.** The bounds are epoch ms from the browser, but `startOf("day")` and the month calculations run in the server's timezone. Near month boundaries, a server in UTC and a browser in UTC+7 can disagree.
7. **Date strings are non-ISO.** `moment("2026-6-5 08:00")` isn't ISO 8601, so moment falls back to `new Date()` parsing with a deprecation warning. A `null` `start_time_str` produces an Invalid Date. Solar 29/02 yearly events are invalid in non-leap years.
8. **Aborted requests aren't caught.** `onRangeChange` aborts the previous request, and `fetcher.request` rethrows the resulting `CanceledError`. `apiGetEvents` and the effect have no `.catch`, so it surfaces as an unhandled promise rejection. The effect also has no cleanup function.
9. **Some fields aren't displayed.** `description` is never shown and `location` isn't in the model.
10. **Days are enumerated in loops.** Both the client memos and the server enumerate every day in the range and run a lunar conversion per day. That's cheap for a month or week view, but it scales linearly if larger ranges such as agenda or custom views are ever added.
