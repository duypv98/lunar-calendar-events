import pool from "@/lib/db";
import { REMINDERS_SELECT } from "@/lib/services/event";
import Event, { EventReminder, EventReminderType, MAX_REMINDER_OFFSET_MINUTES } from "@/models/Event";
import { CalendarEvent, expandEvents } from "@/utils/expandEvents";
import { SolarDate } from "@nghiavuive/lunar_date_vi";
import _ from "lodash";
import moment from "moment";

type ReminderEvent = Event & { discord_id: string };

export type DueReminder = {
  key: string;
  fireAt: Date;
  reminder: EventReminder & { id: number };
  event: ReminderEvent;
  occurrence: CalendarEvent;
};

const getFireAt = (reminder: EventReminder, start: Date): Date | null => {
  if (reminder.type === EventReminderType.Before) {
    return moment(start).subtract(reminder.offset_minutes ?? 0, "minutes").toDate();
  }
  if (!reminder.time_str) return null;
  const [hour, minute] = reminder.time_str.split(":").map(Number);
  const day = moment(start).startOf("day");
  if (reminder.type === EventReminderType.DayBefore) day.subtract(1, "day");
  return day.hour(hour).minute(minute).toDate();
};

export const computeDueReminders = async (from: Date, to: Date, eventId?: number): Promise<DueReminder[]> => {
  const values: unknown[] = [];
  let eventFilter = "";
  if (eventId) {
    values.push(eventId);
    eventFilter = "AND events.id = $1";
  }
  const { rows } = await pool.query<ReminderEvent>(`
    SELECT events.*, u.discord_id, ${REMINDERS_SELECT}
    FROM events
    JOIN users u ON u.id = events.user_id
    WHERE events.deleted_at IS NULL
      AND u.discord_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM event_reminders r WHERE r.event_id = events.id)
      ${eventFilter}
  `, values);
  if (!rows.length) return [];

  // An occurrence can fire up to 7 days before it starts, or later on the same day.
  const rangeStart = moment(from).subtract(1, "day").startOf("day");
  const rangeEnd = moment(to).add(MAX_REMINDER_OFFSET_MINUTES + 24 * 60, "minutes").endOf("day");
  const days = Array.from({ length: rangeEnd.diff(rangeStart, "days") + 1 }, (_, i) => rangeStart.clone().add(i, "days"));
  const years = _.uniq(days.map((d) => d.year()));
  const lunarYears = _.uniq(days.map((d) => new SolarDate(d.toDate()).toLunarDate().get().year));

  const due: DueReminder[] = [];
  for (const event of rows) {
    let occurrences: CalendarEvent[];
    try {
      occurrences = expandEvents([event], { years, lunarYears });
    } catch (err) {
      console.error(`[reminders] cannot expand event ${event.id}`, err);
      continue;
    }
    for (const occurrence of occurrences) {
      const start = occurrence.start.getTime();
      if (Number.isNaN(start) || start < rangeStart.valueOf() || start > rangeEnd.valueOf()) continue;
      for (const reminder of event.reminders as DueReminder["reminder"][]) {
        const fireAt = getFireAt(reminder, occurrence.start);
        if (!fireAt || fireAt < from || fireAt >= to) continue;
        due.push({ key: `${reminder.id}:${start}`, fireAt, reminder, event, occurrence });
      }
    }
  }
  return due;
};
