import { SolarDate } from "@nghiavuive/lunar_date_vi";
import _ from "lodash";
import moment from "moment";
import pool from "../db";
import {
  EventCategory,
  EventInput,
  EventRecurringType,
  EventReminder,
  EventReminderType,
  MAX_EVENT_REMINDERS,
  MAX_REMINDER_OFFSET_MINUTES,
} from "@/models/Event";
import type { PoolClient } from "pg";

export type { EventInput };

const TIME_STR_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const EVENT_COLUMNS = [
  "title",
  "description",
  "category",
  "recurring_type",
  "start_time",
  "end_time",
  "start_time_str",
  "end_time_str",
  "recurring_month",
  "recurring_date",
  "is_lunar",
  "leap_month",
] as const;

const isIntInRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export const REMINDERS_SELECT = `
  COALESCE((
    SELECT json_agg(json_build_object('id', r.id, 'type', r.type, 'offset_minutes', r.offset_minutes, 'time_str', r.time_str) ORDER BY r.id)
    FROM event_reminders r
    WHERE r.event_id = events.id
  ), '[]'::json) AS reminders
`;

const validateReminders = (value: unknown): { reminders: EventReminder[]; error?: undefined } | { reminders?: undefined; error: string } => {
  if (value == null) return { reminders: [] };
  if (!Array.isArray(value)) return { error: "Nhắc nhở không hợp lệ" };
  if (value.length > MAX_EVENT_REMINDERS) return { error: `Tối đa ${MAX_EVENT_REMINDERS} nhắc nhở` };
  const reminders: EventReminder[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return { error: "Nhắc nhở không hợp lệ" };
    if (item.type === EventReminderType.Before) {
      if (!isIntInRange(item.offset_minutes, 1, MAX_REMINDER_OFFSET_MINUTES)) return { error: "Thời gian nhắc trước phải từ 1 phút đến 7 ngày" };
      reminders.push({ type: item.type, offset_minutes: item.offset_minutes, time_str: null });
    } else if (item.type === EventReminderType.DayBefore || item.type === EventReminderType.SameDay) {
      if (typeof item.time_str !== "string" || !TIME_STR_REGEX.test(item.time_str)) return { error: "Giờ nhắc phải có dạng HH:mm" };
      reminders.push({ type: item.type, offset_minutes: null, time_str: item.time_str });
    } else {
      return { error: "Loại nhắc nhở không hợp lệ" };
    }
  }
  return { reminders };
};

const replaceReminders = async (client: PoolClient, eventId: number, reminders: EventReminder[]) => {
  await client.query("DELETE FROM event_reminders WHERE event_id = $1", [eventId]);
  const saved: EventReminder[] = [];
  for (const r of reminders) {
    const result = await client.query(
      `INSERT INTO event_reminders (event_id, type, offset_minutes, time_str) VALUES ($1, $2, $3, $4)
      RETURNING id, type, offset_minutes, time_str`,
      [eventId, r.type, r.offset_minutes, r.time_str]
    );
    saved.push(result.rows[0]);
  }
  return saved;
};

const withTransaction = async <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export default class EventService {
  static validate(body: any): { input: EventInput; error?: undefined } | { input?: undefined; error: string } {
    if (!body || typeof body !== "object") return { error: "Dữ liệu không hợp lệ" };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return { error: "Tiêu đề là bắt buộc" };
    if (title.length > 255) return { error: "Tiêu đề tối đa 255 ký tự" };

    if (body.description != null && typeof body.description !== "string") return { error: "Mô tả không hợp lệ" };
    const description = body.description?.trim() || null;

    const category = body.category ?? null;
    if (category !== null && !Object.values(EventCategory).includes(category)) return { error: "Loại sự kiện không hợp lệ" };

    const { reminders, error: reminderError } = validateReminders(body.reminders);
    if (reminderError) return { error: reminderError };

    const recurringType = body.recurring_type;
    if (recurringType === EventRecurringType.None) {
      const { start_time, end_time } = body;
      if (!Number.isFinite(start_time) || !Number.isFinite(end_time)) return { error: "Thời gian bắt đầu và kết thúc là bắt buộc" };
      if (start_time >= end_time) return { error: "Thời gian bắt đầu phải trước thời gian kết thúc" };
      return {
        input: {
          title,
          description,
          category,
          recurring_type: EventRecurringType.None,
          start_time,
          end_time,
          start_time_str: null,
          end_time_str: null,
          recurring_month: null,
          recurring_date: null,
          is_lunar: false,
          leap_month: false,
          reminders,
        },
      };
    }

    if (recurringType === EventRecurringType.Yearly) {
      const isLunar = body.is_lunar === true;
      const { recurring_month, recurring_date, start_time_str, end_time_str } = body;
      if (!isIntInRange(recurring_month, 1, 12)) return { error: "Tháng phải từ 1 đến 12" };
      if (!isIntInRange(recurring_date, 1, isLunar ? 30 : 31)) return { error: `Ngày phải từ 1 đến ${isLunar ? 30 : 31}` };
      if (typeof start_time_str !== "string" || !TIME_STR_REGEX.test(start_time_str)
        || typeof end_time_str !== "string" || !TIME_STR_REGEX.test(end_time_str)) {
        return { error: "Giờ bắt đầu và kết thúc phải có dạng HH:mm" };
      }
      if (start_time_str >= end_time_str) return { error: "Giờ bắt đầu phải trước giờ kết thúc" };
      return {
        input: {
          title,
          description,
          category,
          recurring_type: EventRecurringType.Yearly,
          start_time: null,
          end_time: null,
          start_time_str,
          end_time_str,
          recurring_month,
          recurring_date,
          is_lunar: isLunar,
          leap_month: isLunar && body.leap_month === true,
          reminders,
        },
      };
    }

    return { error: "Kiểu lặp lại không hợp lệ" };
  }

  static async create(userId: number, input: EventInput) {
    const columns = ["user_id", ...EVENT_COLUMNS];
    const values = [userId, ...EVENT_COLUMNS.map((c) => input[c])];
    const query = `
      INSERT INTO events (${columns.join(", ")})
      VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})
      RETURNING *
    `;
    return withTransaction(async (client) => {
      const row = (await client.query(query, values)).rows[0];
      const reminders = input.reminders ?? [];
      return { ...row, reminders: await replaceReminders(client, row.id, reminders) };
    });
  }

  static async update(userId: number, id: number, input: EventInput) {
    const values = [...EVENT_COLUMNS.map((c) => input[c]), id, userId];
    const query = `
      UPDATE events
      SET ${EVENT_COLUMNS.map((c, i) => `${c} = $${i + 1}`).join(", ")}
      WHERE id = $${EVENT_COLUMNS.length + 1} AND user_id = $${EVENT_COLUMNS.length + 2} AND deleted_at IS NULL
      RETURNING *
    `;
    return withTransaction(async (client) => {
      const row = (await client.query(query, values)).rows[0];
      if (!row) return null;
      return { ...row, reminders: await replaceReminders(client, row.id, input.reminders ?? []) };
    });
  }

  static async remove(userId: number, id: number) {
    const query = `
      UPDATE events
      SET deleted_at = $3
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
      RETURNING id
    `;
    const result = await pool.query(query, [id, userId, Date.now()]);
    return result.rowCount > 0;
  }

  static async getList(args: {
    userId: number;
    startDate: number;
    endDate: number;
  }) {
    const { userId, startDate, endDate } = args;
    if (!userId || !startDate || !endDate || startDate > endDate) return [];
    const start = moment(startDate).startOf("day");
    const end = moment(endDate).endOf("day");
    const days = end.diff(start, "days") + 1;
    const range = Array.from({ length: days }, (_, i) => moment(start).clone().add(i, "days"));
    const solarMonths = _.uniq(range.map(d => d.get("month") + 1));
    const lunarMonths = _.uniq(range.map((d) => {
      const lunarDate = new SolarDate(d.toDate()).toLunarDate().get();
      return lunarDate.month
    }));
    const query = `
      SELECT events.*, ${REMINDERS_SELECT} FROM events
      WHERE user_id = $1
      AND deleted_at IS NULL
      AND (
        (
          start_time >= $2 AND start_time < $3
        ) 
          OR 
        (
          recurring_type = 4
          AND
          (
           (
              recurring_month = ANY($4) AND is_lunar = $5
           )
           OR
           (
              recurring_month = ANY($6) AND is_lunar = $7
           )
          )
        )
      )
    `;

    const values = [
      userId,
      start.clone().valueOf(),
      end.clone().valueOf(),
      solarMonths,
      false,
      lunarMonths,
      true
    ];

    const result = await pool.query(query, values);
    return result.rows;
  }
}