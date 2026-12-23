import moment from "moment";
import cron from "node-cron";
import { syncReminders } from "./scheduler";

const TIMEZONE = process.env.TZ || "Asia/Ho_Chi_Minh";

declare global {
  var reminderCronStarted: boolean | undefined;
}

const runSync = async (label: string, from: Date) => {
  try {
    const to = moment().add(1, "day").startOf("day").toDate();
    const result = await syncReminders(from, to);
    console.log(`[reminders] ${label}: due=${result.due} scheduled=${result.scheduled} created=${result.created} cancelled=${result.cancelled}`);
  } catch (err) {
    console.error(`[reminders] ${label} failed`, err);
  }
};

export const startReminderCron = () => {
  if (global.reminderCronStarted) return;
  global.reminderCronStarted = true;
  console.log(`[reminders] cron started (${TIMEZONE})`);

  runSync("startup", new Date());
  cron.schedule("0 0 * * *", () => runSync("daily scan", moment().startOf("day").toDate()), {
    name: "reminders-daily-scan",
    timezone: TIMEZONE,
    noOverlap: true,
  });
  cron.schedule("*/5 * * * *", () => runSync("re-sync", new Date()), {
    name: "reminders-resync",
    timezone: TIMEZONE,
    noOverlap: true,
  });
};
