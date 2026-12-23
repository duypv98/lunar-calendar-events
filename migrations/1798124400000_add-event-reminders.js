/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.up = (pgm) => {
  pgm.createTable('event_reminders', {
    id: 'id',
    event_id: {
      type: 'integer',
      notNull: true,
      references: '"events"',
      onDelete: 'CASCADE',
    },
    type: { type: 'varchar(16)', notNull: true }, // before | day_before | same_day
    offset_minutes: { type: 'integer', notNull: false }, // For "before"
    time_str: { type: 'varchar(5)', notNull: false }, // HH:mm for "day_before" / "same_day"
  });
  pgm.createIndex('event_reminders', 'event_id');

  pgm.createTable('reminder_logs', {
    id: 'id',
    reminder_id: {
      type: 'integer',
      notNull: true,
      references: '"event_reminders"',
      onDelete: 'CASCADE',
    },
    occurrence_start: { type: 'bigint', notNull: true },
    sent_at: { type: 'bigint', notNull: true },
    error: { type: 'text', notNull: false },
  });
  pgm.addConstraint('reminder_logs', 'reminder_logs_reminder_occurrence_unique', {
    unique: ['reminder_id', 'occurrence_start'],
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropTable('reminder_logs');
  pgm.dropTable('event_reminders');
};
