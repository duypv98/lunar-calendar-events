import { SolarDate } from "@nghiavuive/lunar_date_vi";
import _ from "lodash";
import moment from "moment";
import pool from "../db";
import { EventCategory, EventInput, EventRecurringType } from "@/models/Event";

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
    const result = await pool.query(query, values);
    return result.rows[0];
  }

  static async update(userId: number, id: number, input: EventInput) {
    const values = [...EVENT_COLUMNS.map((c) => input[c]), id, userId];
    const query = `
      UPDATE events
      SET ${EVENT_COLUMNS.map((c, i) => `${c} = $${i + 1}`).join(", ")}
      WHERE id = $${EVENT_COLUMNS.length + 1} AND user_id = $${EVENT_COLUMNS.length + 2} AND deleted_at IS NULL
      RETURNING *
    `;
    const result = await pool.query(query, values);
    return result.rows[0] ?? null;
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
      SELECT * FROM events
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