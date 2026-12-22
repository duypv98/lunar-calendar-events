import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import Event, { EVENT_CATEGORIES, EventCategory, getEventCategoryStyle } from "@/models/Event";
import { CalendarEvent } from "@/utils/expandEvents";
import { SolarDate } from "@nghiavuive/lunar_date_vi";
import { cn } from "cn";
import { PencilIcon } from "lucide-react";
import moment from "moment";
import "moment/locale/vi";

export const LUNAR_MONTH_NAMES = [
  "Giêng", "Hai", "Ba", "Tư", "Năm", "Sáu",
  "Bảy", "Tám", "Chín", "Mười", "Mười một", "Chạp",
];

export type EventCategoryFilters = Record<EventCategory, boolean>;

type Props = {
  today: Date;
  todayEvents: CalendarEvent[];
  filters: EventCategoryFilters;
  onFiltersChange: (filters: EventCategoryFilters) => void;
  onEditEvent: (event: Event) => void;
};

const CalendarSidebar = ({ today, todayEvents, filters, onFiltersChange, onEditEvent }: Props) => {
  const mToday = moment(today);
  const weekday = mToday.format("dddd");
  const lunarDate = new SolarDate(today).toLunarDate();
  const lunar = lunarDate.get();

  return <aside className="hidden w-64 shrink-0 flex-col gap-4 overflow-y-auto text-white md:flex">
    <div>
      <p className="text-sm font-semibold">
        {weekday.charAt(0).toUpperCase() + weekday.slice(1)}, tháng {mToday.month() + 1} năm {mToday.year()}
      </p>
      <p className="text-[112px] leading-none font-black tracking-tight">{mToday.date()}</p>
      <p className="mt-4 text-sm font-semibold text-[#f08a7e]">
        Ngày {lunar.day} tháng {LUNAR_MONTH_NAMES[lunar.month - 1]}{lunar.leap_month ? " (nhuận)" : ""}
      </p>
      <p className="mt-1 text-xs text-white/60">
        Ngày {lunarDate.getDayName()}, năm {lunar.year_name}
      </p>
    </div>

    <Separator className="bg-white/15" />

    <div className="flex flex-col gap-3">
      <p className="text-sm font-bold">{todayEvents.length} sự kiện</p>
      {todayEvents.map((e, index) => {
        const style = getEventCategoryStyle(e.resource.category);
        const time = e.allDay
          ? "Cả ngày"
          : `${moment(e.start).format("HH:mm")} – ${moment(e.end).format("HH:mm")}`;
        return <div key={`${e.resource.id}-${index}`} className="group flex gap-2">
          <span className={cn("mt-1 size-2.5 shrink-0 rounded-[3px]", style.dotClassName)} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{e.title}</p>
            <p className="text-xs text-white/60">{[time, style.label].filter(Boolean).join(" · ")}</p>
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Sửa"
            onClick={() => onEditEvent(e.resource)}
            className="shrink-0 text-white/60 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white focus-visible:opacity-100"
          >
            <PencilIcon />
          </Button>
        </div>
      })}
    </div>

    <Separator className="bg-white/15" />

    <div className="flex flex-col gap-3 pb-2">
      <p className="text-sm font-bold">Loại sự kiện</p>
      {Object.values(EventCategory).map((category) => {
        const style = EVENT_CATEGORIES[category];
        const id = `event-category-${category}`;
        return <div key={category} className="flex items-center gap-2.5">
          <Checkbox
            id={id}
            checked={filters[category]}
            onCheckedChange={(checked) => onFiltersChange({ ...filters, [category]: checked === true })}
            className={cn("border-white/40", style.checkboxClassName)}
          />
          <Label htmlFor={id} className="text-sm font-normal text-white">{style.label}</Label>
        </div>
      })}
    </div>
  </aside>
}

export default CalendarSidebar;
