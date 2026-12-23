export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.CRON_ENABLED === "true") {
    const { startReminderCron } = await import("./lib/reminders/cron");
    startReminderCron();
  }
}
