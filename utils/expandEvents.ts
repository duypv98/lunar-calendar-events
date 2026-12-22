import Event, { EventRecurringType } from "@/models/Event";
import { LunarDate } from "@nghiavuive/lunar_date_vi";
import moment from "moment";

export type CalendarEvent = {
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  resource: Event;
};

const isAllDay = (start: Date, end: Date) => {
  const startOfDay = moment(start).startOf("day");
  return startOfDay.isSame(start) && moment(end).diff(startOfDay, "minutes") >= 24 * 60 - 1;
};

const toCalendarEvent = (event: Event, start: Date, end: Date): CalendarEvent => ({
  title: event.title,
  start,
  end,
  allDay: isAllDay(start, end),
  resource: event,
});

export const expandEvents = (
  events: Event[],
  { years, lunarYears }: { years: number[]; lunarYears: number[] }
): CalendarEvent[] => {
  return events.flatMap((e) => {
    let startTime = e.start_time;
    let endTime = e.end_time;

    if (!startTime || !endTime) {
      // Check recurring
      if (e.recurring_type === EventRecurringType.Yearly) {
        // TODO: range of recurring
        if (e.is_lunar) {
          return lunarYears.map((ly) => {
            const ld = new LunarDate({ year: ly, month: e.recurring_month, day: e.recurring_date, leap_month: e.leap_month });
            ld.init();
            const sl = ld.toSolarDate().get();
            const start = moment(`${sl.year}-${sl.month}-${sl.day} ${e.start_time_str}`);
            const end = moment(`${sl.year}-${sl.month}-${sl.day} ${e.end_time_str}`);
            return toCalendarEvent(e, start.toDate(), end.toDate());
          })
        } else {
          return years.map((y) => {
            const start = moment(`${y}-${e.recurring_month}-${e.recurring_date} ${e.start_time_str}`);
            const end = moment(`${y}-${e.recurring_month}-${e.recurring_date} ${e.end_time_str}`);
            return toCalendarEvent(e, start.toDate(), end.toDate());
          })
        }
      }
    }
    if (!startTime || !endTime) return null;

    return toCalendarEvent(e, new Date(Number(startTime)), new Date(Number(endTime)));
  }).filter(Boolean);
};
