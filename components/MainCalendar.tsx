import { apiGetEvents } from "@/apis/event.api";
import CalendarSidebar, { EventCategoryFilters } from "@/components/CalendarSidebar";
import CalendarToolbar from "@/components/CalendarToolbar";
import EventFormDialog from "@/components/EventFormDialog";
import { Card } from "@/components/ui/card";
import Event, { EventCategory, getEventCategoryStyle } from "@/models/Event";
import { CalendarEvent, expandEvents } from "@/utils/expandEvents";
import { SolarDate } from "@nghiavuive/lunar_date_vi";
import { cn } from "cn";
import _ from "lodash";
import moment from 'moment';
import "moment/locale/vi";
import { useSession } from "next-auth/react";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CalendarProps, Components, DateHeaderProps, EventProps, HeaderProps, momentLocalizer } from "react-big-calendar";
const localizer = momentLocalizer(moment);

const formatWeekday = (date: Date) => {
  const day = moment(date).day();
  return day === 0 ? "CN" : `T${day + 1}`;
};

const getLunarLabel = (date: Date, withMonth = false) => {
  const lunarDate = new SolarDate(date).toLunarDate().get();
  let text = `${lunarDate.day}`;
  if (lunarDate.day === 1 || withMonth) {
    text = `${lunarDate.day}/${lunarDate.month}`;
    if (lunarDate.leap_month) text += " (nhuận)";
  }
  return { text, highlight: lunarDate.day === 1 || lunarDate.day === 15 };
};

const MonthDateHeader = ({ date, isOffRange, onDrillDown }: DateHeaderProps) => {
  const m = moment(date);
  const isToday = m.isSame(new Date(), "day");
  const lunar = getLunarLabel(date);
  return <div className="flex items-start justify-between px-2 pt-1.5">
    <button
      type="button"
      onClick={onDrillDown}
      className={cn(
        "flex size-6 items-center justify-center rounded-full text-sm font-semibold text-[#1b1e2b]",
        { "text-[#c0392b]": m.day() === 0 },
        { "text-[#6b7280]": isOffRange && m.day() !== 0 },
        { "bg-[#1b1e2b] text-white": isToday },
      )}
    >{m.date()}</button>
    <span className={cn("pt-1 text-[11px] text-[#6b7280]", { "font-semibold text-[#c0392b]": lunar.highlight })}>
      {lunar.text}
    </span>
  </div>
};

const MonthHeader = ({ date, label }: HeaderProps) => {
  return <span className={cn({ "text-[#c0392b]": moment(date).day() === 0 })}>{label}</span>
};

const WeekHeader = ({ date }: HeaderProps) => {
  const m = moment(date);
  const lunar = getLunarLabel(date, m.day() === 1);
  return <div className="flex flex-col items-center leading-tight">
    <span className={cn({ "text-[#c0392b]": m.day() === 0 })}>{formatWeekday(date)} {m.date()}</span>
    <span className={cn("text-[11px] font-normal text-[#6b7280]", { "font-semibold text-[#c0392b]": lunar.highlight })}>
      {lunar.text}
    </span>
  </div>
};

const MonthEvent = ({ event, title }: EventProps<CalendarEvent>) => {
  const m = moment(event.start);
  const time = m.minute() ? m.format("H[h]mm") : m.format("H[h]");
  return <span>{event.allDay ? title : `${time} ${title}`}</span>
};

const AgendaEvent = ({ event, title }: EventProps<CalendarEvent>) => {
  return <span className="flex items-center gap-2">
    <span className={cn("size-2.5 shrink-0 rounded-[3px]", getEventCategoryStyle(event.resource.category).dotClassName)} />
    {title}
  </span>
};

const isCategoryVisible = (event: CalendarEvent, filters: EventCategoryFilters) => {
  const category = event.resource.category;
  return !category || filters[category] !== false;
};

const MainCalendar = () => {
  const { status, data: session } = useSession();
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedRawEvents, setSelectedRawEvents] = useState<Event[]>([]);
  const [view, setView] = useState<CalendarProps["view"]>("month");
  const [filters, setFilters] = useState<EventCategoryFilters>(() => (
    Object.fromEntries(Object.values(EventCategory).map((c) => [c, true])) as EventCategoryFilters
  ));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [dialog, setDialog] = useState<{ open: boolean; event: Event | null }>({ open: false, event: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [range, setRange] = useState<Date[] | { start: Date; end: Date }>({
    start: moment().startOf("month").toDate(),
    end: moment().endOf("month").toDate()
  });
  const getEventController = useRef<AbortController | null>(null);
  const lunarYears = useMemo(() => {
    const startDate = Array.isArray(range) ? range[0] : range.start;
    const endDate = (Array.isArray(range) ? range[1] : range.end) || startDate;
    const days = moment(endDate).diff(moment(startDate), "days") + 1;
    const mRange = Array.from({ length: days }, (_, index) => {
      return moment(startDate).clone().add(index, "days").toDate();
    });
    return _.uniq(mRange.map((m) => {
      return new SolarDate(m).toLunarDate().get().year;
    }))
  }, [range]);

  const years = useMemo(() => {
    const startDate = Array.isArray(range) ? range[0] : range.start;
    const endDate = (Array.isArray(range) ? range[1] : range.end) || startDate;
    const days = moment(endDate).diff(moment(startDate), "days") + 1;
    const mRange = Array.from({ length: days }, (_, index) => {
      return moment(startDate).clone().add(index, "days");
    });
    return _.uniq(mRange.map((m) => {
      return m.year();
    }))
  }, [lunarYears]);

  // @ts-ignore
  const userId = +session?.user?.id;
  useEffect(() => {
    if (status !== "authenticated" || isNaN(userId) || !userId) return;
    const startDate = Array.isArray(range) ? range[0] : range.start;
    const endDate = (Array.isArray(range) ? range[1] : range.end) || startDate;
    const controller = new AbortController();
    getEventController.current = controller;
    apiGetEvents({
      startDate: startDate.getTime(),
      endDate: endDate.getTime(),
      signal: controller.signal
    }).then((events) => {
      startTransition(() => {
        setEvents(events);
      })
    })
  }, [status, userId, range, reloadKey]);

  useEffect(() => {
    if (status !== "authenticated" || isNaN(userId) || !userId) return;
    apiGetEvents({
      startDate: moment(selectedDate).startOf("day").valueOf(),
      endDate: moment(selectedDate).endOf("day").valueOf(),
    }).then((events) => {
      startTransition(() => {
        setSelectedRawEvents(events);
      })
    })
  }, [status, userId, selectedDate, reloadKey]);

  const calendarEvents = useMemo(() => {
    return expandEvents(events, { years, lunarYears }).filter((e) => isCategoryVisible(e, filters));
  }, [events, years, lunarYears, filters]);

  const selectedEvents = useMemo(() => {
    const dayStart = moment(selectedDate).startOf("day");
    const dayEnd = moment(selectedDate).endOf("day");
    return _.sortBy(
      expandEvents(selectedRawEvents, {
        years: [dayStart.year()],
        lunarYears: [new SolarDate(selectedDate).toLunarDate().get().year],
      }).filter((e) => (
        moment(e.start).isSameOrBefore(dayEnd) && moment(e.end).isAfter(dayStart) && isCategoryVisible(e, filters)
      )),
      [(e) => !e.allDay, (e) => e.start.getTime()]
    );
  }, [selectedRawEvents, selectedDate, filters]);

  const eventPropGetter = useCallback((event: CalendarEvent) => {
    if (view === "agenda") return {};
    return { className: getEventCategoryStyle(event.resource.category).className };
  }, [view]);

  const dayPropGetter = useCallback((date: Date) => {
    if (!moment(date).isSame(selectedDate, "day")) return {};
    return { style: { backgroundColor: "#eaf1fb", boxShadow: "inset 0 0 0 1.5px #3f63ad" } };
  }, [selectedDate]);

  const selectToday = useCallback(() => setSelectedDate(new Date()), []);
  const openCreate = useCallback(() => setDialog({ open: true, event: null }), []);
  const openEdit = useCallback((event: Event) => setDialog({ open: true, event }), []);
  const onDialogOpenChange = useCallback((open: boolean) => setDialog((prev) => ({ ...prev, open })), []);
  const onSaved = useCallback(() => setReloadKey((key) => key + 1), []);

  const components = useMemo<Components<CalendarEvent>>(() => ({
    toolbar: (props) => <CalendarToolbar {...props} onAddEvent={openCreate} onToday={selectToday} />,
    month: {
      header: MonthHeader,
      dateHeader: MonthDateHeader,
      event: MonthEvent,
    },
    week: {
      header: WeekHeader,
    },
    agenda: {
      event: AgendaEvent,
    },
  }), [openCreate, selectToday]);

  return <div className="flex h-full min-h-0 w-full flex-1 gap-6">
    <CalendarSidebar
      date={selectedDate}
      events={selectedEvents}
      filters={filters}
      onFiltersChange={setFilters}
      onEditEvent={openEdit}
    />
    <Card className="relative min-h-[600px] min-w-0 flex-1 gap-0 bg-white py-0 text-[#1b1e2b] ring-0">
      <Calendar<CalendarEvent>
        className="absolute inset-0"
        localizer={localizer}
        onRangeChange={(range) => {
          if (getEventController.current) {
            getEventController.current.abort();
          }
          setRange(range);
        }}
        events={calendarEvents}
        startAccessor="start"
        endAccessor="end"
        views={["month", "week", "day", "agenda"]}
        view={view}
        onView={setView}
        popup
        selectable
        onSelectSlot={({ start }) => setSelectedDate(start)}
        messages={{
          showMore: (n) => `+${n} sự kiện`,
          allDay: "Cả ngày",
          date: "Ngày",
          time: "Thời gian",
          event: "Sự kiện",
          noEventsInRange: "Không có sự kiện nào.",
        }}
        formats={{ weekdayFormat: formatWeekday }}
        eventPropGetter={eventPropGetter}
        dayPropGetter={dayPropGetter}
        components={components}
      />
    </Card>
    <EventFormDialog
      open={dialog.open}
      event={dialog.event}
      onOpenChange={onDialogOpenChange}
      onSaved={onSaved}
    />
  </div>
}

export default MainCalendar;
