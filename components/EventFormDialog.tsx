import { apiCreateEvent, apiDeleteEvent, apiUpdateEvent, EventInput } from "@/apis/event.api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import Event, {
  EVENT_CATEGORIES,
  EventCategory,
  EventRecurringType,
  EventReminder,
  EventReminderType,
  MAX_EVENT_REMINDERS,
} from "@/models/Event";
import { cn } from "cn";
import { BellPlusIcon, Loader2, Trash2Icon, XIcon } from "lucide-react";
import moment from "moment";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

type Repeat = "none" | "solar" | "lunar";

type ReminderUnit = "minute" | "hour" | "day";

type ReminderForm = {
  type: EventReminderType;
  amount: string;
  unit: ReminderUnit;
  time: string;
};

const REMINDER_UNIT_MINUTES: Record<ReminderUnit, number> = { minute: 1, hour: 60, day: 24 * 60 };

const REMINDER_TYPE_LABELS: Record<EventReminderType, string> = {
  [EventReminderType.Before]: "Trước sự kiện",
  [EventReminderType.DayBefore]: "Hôm trước lúc",
  [EventReminderType.SameDay]: "Trong ngày lúc",
};

const DEFAULT_REMINDER: ReminderForm = { type: EventReminderType.Before, amount: "30", unit: "minute", time: "08:00" };

const toReminderForm = (reminder: EventReminder): ReminderForm => {
  if (reminder.type !== EventReminderType.Before) {
    return { ...DEFAULT_REMINDER, type: reminder.type, time: reminder.time_str ?? DEFAULT_REMINDER.time };
  }
  const minutes = reminder.offset_minutes ?? 0;
  const unit: ReminderUnit = minutes % REMINDER_UNIT_MINUTES.day === 0 ? "day" : minutes % REMINDER_UNIT_MINUTES.hour === 0 ? "hour" : "minute";
  return { ...DEFAULT_REMINDER, amount: `${minutes / REMINDER_UNIT_MINUTES[unit]}`, unit };
};

const toReminderInput = (reminder: ReminderForm): EventReminder => reminder.type === EventReminderType.Before
  ? { type: reminder.type, offset_minutes: Number(reminder.amount) * REMINDER_UNIT_MINUTES[reminder.unit], time_str: null }
  : { type: reminder.type, offset_minutes: null, time_str: reminder.time };

type FormState = {
  title: string;
  description: string;
  category: EventCategory | "none";
  repeat: Repeat;
  date: string;
  day: string;
  month: string;
  leapMonth: boolean;
  allDay: boolean;
  startTime: string;
  endTime: string;
  reminders: ReminderForm[];
};

const ALL_DAY_START = "00:00";
const ALL_DAY_END = "23:59";

const toFormState = (event: Event | null): FormState => {
  const now = moment();
  const state: FormState = {
    title: event?.title ?? "",
    description: event?.description ?? "",
    category: event?.category ?? "none",
    repeat: "none",
    date: now.format("YYYY-MM-DD"),
    day: `${now.date()}`,
    month: `${now.month() + 1}`,
    leapMonth: false,
    allDay: false,
    startTime: "09:00",
    endTime: "10:00",
    reminders: (event?.reminders ?? []).map(toReminderForm),
  };
  if (!event) return state;

  if (event.recurring_type === EventRecurringType.Yearly) {
    state.repeat = event.is_lunar ? "lunar" : "solar";
    state.day = `${event.recurring_date ?? ""}`;
    state.month = `${event.recurring_month ?? ""}`;
    state.leapMonth = event.is_lunar && event.leap_month;
    state.startTime = event.start_time_str?.slice(0, 5) ?? ALL_DAY_START;
    state.endTime = event.end_time_str?.slice(0, 5) ?? ALL_DAY_END;
  } else if (event.start_time && event.end_time) {
    const start = moment(Number(event.start_time));
    state.date = start.format("YYYY-MM-DD");
    state.startTime = start.format("HH:mm");
    state.endTime = moment(Number(event.end_time)).format("HH:mm");
  }
  state.allDay = state.startTime === ALL_DAY_START && state.endTime === ALL_DAY_END;
  return state;
};

const toInput = (form: FormState): EventInput => {
  const startTime = form.allDay ? ALL_DAY_START : form.startTime;
  const endTime = form.allDay ? ALL_DAY_END : form.endTime;
  const isOneOff = form.repeat === "none";
  const isLunar = form.repeat === "lunar";
  return {
    title: form.title.trim(),
    description: form.description.trim() || null,
    category: form.category === "none" ? null : form.category,
    recurring_type: isOneOff ? EventRecurringType.None : EventRecurringType.Yearly,
    start_time: isOneOff ? moment(`${form.date} ${startTime}`, "YYYY-MM-DD HH:mm").valueOf() : null,
    end_time: isOneOff ? moment(`${form.date} ${endTime}`, "YYYY-MM-DD HH:mm").valueOf() : null,
    start_time_str: isOneOff ? null : startTime,
    end_time_str: isOneOff ? null : endTime,
    recurring_month: isOneOff ? null : Number(form.month),
    recurring_date: isOneOff ? null : Number(form.day),
    is_lunar: isLunar,
    leap_month: isLunar && form.leapMonth,
    reminders: form.reminders.map(toReminderInput),
  };
};

type Props = {
  open: boolean;
  event: Event | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

const EventFormDialog = ({ open, event, onOpenChange, onSaved }: Props) => {
  const [form, setForm] = useState<FormState>(() => toFormState(event));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const busy = saving || deleting;

  useEffect(() => {
    if (open) setForm(toFormState(event));
    else setConfirmOpen(false);
  }, [open, event]);

  const update = (patch: Partial<FormState>) => setForm((prev) => ({ ...prev, ...patch }));
  const updateReminder = (index: number, patch: Partial<ReminderForm>) => setForm((prev) => ({
    ...prev,
    reminders: prev.reminders.map((r, i) => i === index ? { ...r, ...patch } : r),
  }));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const input = toInput(form);
      if (event) await apiUpdateEvent(event.id, input);
      else await apiCreateEvent(input);
      toast.success("Đã lưu sự kiện");
      onSaved();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error ?? "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    setDeleting(true);
    try {
      await apiDeleteEvent(event.id);
      toast.success("Đã xóa sự kiện");
      setConfirmOpen(false);
      onSaved();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error ?? "Có lỗi xảy ra");
    } finally {
      setDeleting(false);
    }
  };

  return <Dialog open={open} onOpenChange={(value) => !busy && onOpenChange(value)}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{event ? "Sửa sự kiện" : "Thêm sự kiện"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="event-title">Tiêu đề</Label>
          <Input
            id="event-title"
            required
            maxLength={255}
            value={form.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label>Loại</Label>
          <Select value={form.category} onValueChange={(value) => update({ category: value as FormState["category"] })}>
            <SelectTrigger className="w-full" aria-label="Loại"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Không phân loại</SelectItem>
              {Object.values(EventCategory).map((category) => <SelectItem key={category} value={category}>
                <span className={cn("size-2.5 shrink-0 rounded-[3px]", EVENT_CATEGORIES[category].dotClassName)} />
                {EVENT_CATEGORIES[category].label}
              </SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="event-description">Mô tả</Label>
          <Textarea
            id="event-description"
            value={form.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label>Lặp lại</Label>
          <Select value={form.repeat} onValueChange={(value) => update({ repeat: value as Repeat })}>
            <SelectTrigger className="w-full" aria-label="Lặp lại"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Không lặp lại</SelectItem>
              <SelectItem value="solar">Hằng năm (dương lịch)</SelectItem>
              <SelectItem value="lunar">Hằng năm (âm lịch)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {form.repeat === "none"
          ? <div className="flex flex-col gap-2">
            <Label htmlFor="event-date">Ngày</Label>
            <Input
              id="event-date"
              type="date"
              required
              value={form.date}
              onChange={(e) => update({ date: e.target.value })}
            />
          </div>
          : <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-day">Ngày</Label>
              <Input
                id="event-day"
                type="number"
                required
                min={1}
                max={form.repeat === "lunar" ? 30 : 31}
                value={form.day}
                onChange={(e) => update({ day: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-month">Tháng</Label>
              <Input
                id="event-month"
                type="number"
                required
                min={1}
                max={12}
                value={form.month}
                onChange={(e) => update({ month: e.target.value })}
              />
            </div>
          </div>}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="event-all-day"
              checked={form.allDay}
              onCheckedChange={(checked) => update({ allDay: checked === true })}
            />
            <Label htmlFor="event-all-day" className="font-normal">Cả ngày</Label>
          </div>
          {form.repeat === "lunar" && <div className="flex items-center gap-2">
            <Checkbox
              id="event-leap-month"
              checked={form.leapMonth}
              onCheckedChange={(checked) => update({ leapMonth: checked === true })}
            />
            <Label htmlFor="event-leap-month" className="font-normal">Tháng nhuận</Label>
          </div>}
        </div>

        {!form.allDay && <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="event-start">Bắt đầu</Label>
            <Input
              id="event-start"
              type="time"
              required
              value={form.startTime}
              onChange={(e) => update({ startTime: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="event-end">Kết thúc</Label>
            <Input
              id="event-end"
              type="time"
              required
              value={form.endTime}
              onChange={(e) => update({ endTime: e.target.value })}
            />
          </div>
        </div>}

        <div className="flex flex-col gap-2">
          <Label>Nhắc nhở</Label>
          {form.reminders.map((reminder, index) => <div key={index} className="flex items-center gap-2">
            <Select
              value={reminder.type}
              onValueChange={(value) => updateReminder(index, { type: value as EventReminderType })}
            >
              <SelectTrigger className="w-36 shrink-0" aria-label="Loại nhắc nhở"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.values(EventReminderType).map((type) => <SelectItem key={type} value={type}>
                  {REMINDER_TYPE_LABELS[type]}
                </SelectItem>)}
              </SelectContent>
            </Select>
            {reminder.type === EventReminderType.Before
              ? <>
                <Input
                  type="number"
                  required
                  min={1}
                  max={reminder.unit === "day" ? 7 : reminder.unit === "hour" ? 168 : 10080}
                  aria-label="Thời lượng"
                  className="min-w-0 flex-1"
                  value={reminder.amount}
                  onChange={(e) => updateReminder(index, { amount: e.target.value })}
                />
                <Select value={reminder.unit} onValueChange={(value) => updateReminder(index, { unit: value as ReminderUnit })}>
                  <SelectTrigger className="w-24 shrink-0" aria-label="Đơn vị"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minute">phút</SelectItem>
                    <SelectItem value="hour">giờ</SelectItem>
                    <SelectItem value="day">ngày</SelectItem>
                  </SelectContent>
                </Select>
              </>
              : <Input
                type="time"
                required
                aria-label="Giờ nhắc"
                className="min-w-0 flex-1"
                value={reminder.time}
                onChange={(e) => updateReminder(index, { time: e.target.value })}
              />}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Xóa nhắc nhở"
              onClick={() => update({ reminders: form.reminders.filter((_, i) => i !== index) })}
            >
              <XIcon />
            </Button>
          </div>)}
          {form.reminders.length < MAX_EVENT_REMINDERS && <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => update({ reminders: [...form.reminders, { ...DEFAULT_REMINDER }] })}
          >
            <BellPlusIcon />
            Thêm nhắc nhở
          </Button>}
          <p className="text-xs text-muted-foreground">
            Nhắc nhở được gửi qua Discord, cần lưu Discord ID trong Thông tin cá nhân.
          </p>
        </div>

        <DialogFooter>
          {event && <AlertDialog open={confirmOpen} onOpenChange={(value) => !deleting && setConfirmOpen(value)}>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" disabled={busy} className="sm:mr-auto">
                <Trash2Icon />
                Xóa
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Xóa sự kiện?</AlertDialogTitle>
                <AlertDialogDescription>
                  Sự kiện “{event.title}” sẽ bị xóa và không còn hiển thị trên lịch.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Hủy</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={deleting}
                  onClick={(e) => {
                    e.preventDefault();
                    handleDelete();
                  }}
                >
                  {deleting && <Loader2 className="animate-spin" />}
                  Xóa
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Hủy</Button>
          <Button type="submit" disabled={busy} className="bg-[#3f63ad] text-white hover:bg-[#3f63ad]/90">
            {saving && <Loader2 className="animate-spin" />}
            Lưu
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export default EventFormDialog;
