import { EVENT_CATEGORIES } from "@/models/Event";
import { SolarDate } from "@nghiavuive/lunar_date_vi";
import _ from "lodash";
import moment from "moment";
import "moment/locale/vi";
import type { DueReminder } from "./compute";

export const formatReminderMessage = ({ event, occurrence }: Pick<DueReminder, "event" | "occurrence">) => {
  const start = moment(occurrence.start).locale("vi");
  const end = moment(occurrence.end).locale("vi");
  const lunar = new SolarDate(occurrence.start).toLunarDate().get();
  const time = occurrence.allDay ? "Cả ngày" : `${start.format("HH:mm")}–${end.format("HH:mm")}`;
  const date = `${_.upperFirst(start.format("dddd"))} ${start.format("DD/MM/YYYY")}`;
  const lunarDate = `${lunar.day}/${lunar.month}${lunar.leap_month ? " nhuận" : ""} âm lịch`;
  const category = event.category ? EVENT_CATEGORIES[event.category].label : "Không phân loại";

  return [
    `🔔 **Nhắc lịch: ${event.title}**`,
    `Thời gian: ${time}, ${date} (${lunarDate})`,
    `Loại: ${category}`,
    event.description ? `Mô tả: ${event.description}` : null,
  ].filter(Boolean).join("\n");
};
