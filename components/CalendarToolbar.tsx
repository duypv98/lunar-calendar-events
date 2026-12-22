import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarEvent } from "@/utils/expandEvents";
import { ChevronLeft, ChevronRight, PlusIcon } from "lucide-react";
import moment from "moment";
import { ToolbarProps, View } from "react-big-calendar";

const VIEW_LABELS: Partial<Record<View, string>> = {
  month: "Tháng",
  week: "Tuần",
  day: "Ngày",
  agenda: "Danh sách",
};

type Props = ToolbarProps<CalendarEvent> & {
  onAddEvent?: () => void;
  onToday?: () => void;
};

const CalendarToolbar = ({ date, view, views, label, onNavigate, onView, onAddEvent, onToday }: Props) => {
  const viewNames = (Array.isArray(views) ? views : Object.keys(views)) as View[];
  const title = view === "month"
    ? `Tháng ${moment(date).format("M, YYYY")}`
    : label.charAt(0).toUpperCase() + label.slice(1);

  return <div className="flex flex-wrap items-center gap-3 px-4 py-3">
    <h2 className="mr-auto text-xl font-bold text-[#1b1e2b]">{title}</h2>
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon" aria-label="Trước" onClick={() => onNavigate("PREV")}>
        <ChevronLeft />
      </Button>
      <Button variant="outline" onClick={() => {
        onNavigate("TODAY");
        onToday?.();
      }}>Hôm nay</Button>
      <Button variant="ghost" size="icon" aria-label="Sau" onClick={() => onNavigate("NEXT")}>
        <ChevronRight />
      </Button>
    </div>
    <Tabs value={view} onValueChange={(value) => onView(value as View)}>
      <TabsList>
        {viewNames.map((name) => <TabsTrigger
          key={name}
          value={name}
          className="px-2.5 data-active:border-transparent! data-active:bg-[#1b1e2b]! data-active:text-white!"
        >
          {VIEW_LABELS[name] ?? name}
        </TabsTrigger>)}
      </TabsList>
    </Tabs>
    <Button className="bg-[#3f63ad] text-white hover:bg-[#3f63ad]/90" onClick={onAddEvent}>
      <PlusIcon className="w-4 h-4" />
      Thêm sự kiện
    </Button>
  </div>
}

export default CalendarToolbar;
