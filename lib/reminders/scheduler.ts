import pool from "@/lib/db";
import { sendDirectMessage } from "@/lib/discord";
import schedule, { Job } from "node-schedule";
import { computeDueReminders, DueReminder } from "./compute";
import { formatReminderMessage } from "./message";

const MISSED_GRACE_MS = 60 * 1000;

declare global {
  var reminderJobs: Map<string, Job> | undefined;
}

const jobs = (global.reminderJobs ??= new Map<string, Job>());

const fire = async (due: DueReminder) => {
  jobs.delete(due.key);
  const fireAt = due.fireAt.getTime();
  const fresh = (await computeDueReminders(new Date(fireAt - MISSED_GRACE_MS), new Date(fireAt + MISSED_GRACE_MS), due.event.id))
    .find((d) => d.key === due.key && d.fireAt.getTime() === fireAt);
  if (!fresh) return;

  const occurrenceStart = fresh.occurrence.start.getTime();
  const log = await pool.query(
    `INSERT INTO reminder_logs (reminder_id, occurrence_start, sent_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (reminder_id, occurrence_start) DO NOTHING
     RETURNING id`,
    [fresh.reminder.id, occurrenceStart, Date.now()]
  );
  if (!log.rowCount) return;

  try {
    await sendDirectMessage(fresh.event.discord_id, formatReminderMessage(fresh));
    console.log(`[reminders] sent ${fresh.key} to ${fresh.event.discord_id}`);
  } catch (err: any) {
    console.error(`[reminders] failed ${fresh.key}`, err);
    await pool.query("UPDATE reminder_logs SET error = $2 WHERE id = $1", [log.rows[0].id, String(err?.message ?? err)]);
  }
};

const run = (due: DueReminder) => fire(due).catch((err) => console.error(`[reminders] job ${due.key} crashed`, err));

export const syncReminders = async (from: Date, to: Date) => {
  const due = await computeDueReminders(from, to);
  const desired = new Map(due.map((d) => [d.key, d]));
  let cancelled = 0;
  let created = 0;

  for (const [key, job] of jobs) {
    if (desired.has(key)) continue;
    job.cancel();
    jobs.delete(key);
    cancelled++;
  }

  const now = Date.now();
  for (const d of due) {
    if (jobs.has(d.key)) continue;
    if (d.fireAt.getTime() <= now) {
      if (now - d.fireAt.getTime() <= MISSED_GRACE_MS) run(d);
      continue;
    }
    const job = schedule.scheduleJob(d.fireAt, () => run(d));
    if (job) {
      jobs.set(d.key, job);
      created++;
    }
  }

  return { due: due.length, scheduled: jobs.size, created, cancelled };
};
