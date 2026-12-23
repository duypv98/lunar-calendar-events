export enum EventRecurringType {
  None = 0,
  Daily = 1,
  Weekly = 2,
  Monthly = 3,
  Yearly = 4,
}

export enum EventCategory {
  DeathAnniversary = "death_anniversary",
  Birthday = "birthday",
  Family = "family",
  Work = "work",
  Holiday = "holiday",
}

type EventCategoryStyle = { label: string; className: string; dotClassName: string; checkboxClassName: string };

export const EVENT_CATEGORIES: Record<EventCategory, EventCategoryStyle> = {
  [EventCategory.DeathAnniversary]: {
    label: "Ngày giỗ",
    className: "bg-[#3f63ad]! text-white!",
    dotClassName: "bg-[#7f9ee0]",
    checkboxClassName: "data-checked:border-[#7f9ee0]! data-checked:bg-[#7f9ee0]!",
  },
  [EventCategory.Birthday]: {
    label: "Sinh nhật",
    className: "bg-[#a8336b]! text-white!",
    dotClassName: "bg-[#e07aac]",
    checkboxClassName: "data-checked:border-[#e07aac]! data-checked:bg-[#e07aac]!",
  },
  [EventCategory.Family]: {
    label: "Gia đình",
    className: "bg-[#d5efe2]! text-[#1f5a3d]!",
    dotClassName: "bg-[#5cc195]",
    checkboxClassName: "data-checked:border-[#5cc195]! data-checked:bg-[#5cc195]!",
  },
  [EventCategory.Work]: {
    label: "Công việc",
    className: "bg-[#fcebc7]! text-[#7a4f0a]!",
    dotClassName: "bg-[#f2b84b]",
    checkboxClassName: "data-checked:border-[#f2b84b]! data-checked:bg-[#f2b84b]!",
  },
  [EventCategory.Holiday]: {
    label: "Ngày lễ",
    className: "bg-[#b8231f]! text-white!",
    dotClassName: "bg-[#ec7a6f]",
    checkboxClassName: "data-checked:border-[#ec7a6f]! data-checked:bg-[#ec7a6f]!",
  },
};

export const DEFAULT_EVENT_CATEGORY_STYLE: EventCategoryStyle = {
  label: "",
  className: "bg-[#e5e7eb]! text-[#374151]!",
  dotClassName: "bg-[#9ca3af]",
  checkboxClassName: "",
};

export const getEventCategoryStyle = (category: EventCategory | null) =>
  (category && EVENT_CATEGORIES[category]) || DEFAULT_EVENT_CATEGORY_STYLE;

export enum EventReminderType {
  Before = "before",
  DayBefore = "day_before",
  SameDay = "same_day",
}

export type EventReminder = {
  id?: number;
  type: EventReminderType;
  offset_minutes: number | null;
  time_str: string | null;
};

export const MAX_EVENT_REMINDERS = 5;
export const MAX_REMINDER_OFFSET_MINUTES = 7 * 24 * 60;

export type EventInput = {
  title: string;
  description: string | null;
  category: EventCategory | null;
  recurring_type: EventRecurringType.None | EventRecurringType.Yearly;
  start_time: number | null;
  end_time: number | null;
  start_time_str: string | null;
  end_time_str: string | null;
  recurring_month: number | null;
  recurring_date: number | null;
  is_lunar: boolean;
  leap_month: boolean;
  reminders?: EventReminder[];
};

export default class Event {
  id: number;
  title: string;
  description: string | null;
  start_time: number | null;
  end_time: number | null;
  start_time_str: string | null;
  end_time_str: string | null;
  recurring_type: EventRecurringType;
  recurring_dow: number | null;
  recurring_date: number | null;
  recurring_month: number | null;
  deleted_at: number | null;
  leap_month: boolean;
  user_id: number;
  is_lunar: boolean;
  category: EventCategory | null;
  reminders: EventReminder[];

  constructor(data: Partial<Event> = {}) {
    this.id = data.id ?? 0;
    this.title = data.title ?? "";
    this.description = data.description ?? null;
    this.start_time = data.start_time ?? null;
    this.end_time = data.end_time ?? null;
    this.start_time_str = data.start_time_str ?? null;
    this.end_time_str = data.end_time_str ?? null;
    this.recurring_type = data.recurring_type ?? EventRecurringType.None;
    this.recurring_dow = data.recurring_dow ?? null;
    this.recurring_date = data.recurring_date ?? null;
    this.recurring_month = data.recurring_month ?? null;
    this.deleted_at = data.deleted_at ?? null;
    this.leap_month = data.leap_month ?? false;
    this.user_id = data.user_id ?? 0;
    this.is_lunar = data.is_lunar ?? false;
    this.category = data.category ?? null;
    this.reminders = data.reminders ?? [];
  }
}