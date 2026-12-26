import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { StoreUnavailableError } from "@/lib/errors";
import {
  addDays,
  getDefaultPracticeTimes,
  getMoscowDate,
  isPracticeSlotPast,
  isTimeString,
  startOfWeek,
  type PracticeKind,
} from "@/lib/practice-time";

export type { PracticeKind } from "@/lib/practice-time";
export type PracticeSlotStatus = "available" | "full" | "expired";

export type PracticeBooking = {
  id: string;
  accountId: string;
  username: string;
  createdAt: string;
};

export type PracticeSlot = {
  id: string;
  date: string;
  time: string;
  kind: PracticeKind;
  capacity: number;
  note: string | null;
  createdAt: string;
  bookings: PracticeBooking[];
  bookedCount: number;
  status: PracticeSlotStatus;
  isMine: boolean;
  myBookingId: string | null;
};

export type MyPracticeBooking = {
  bookingId: string;
  slotId: string;
  date: string;
  time: string;
  kind: PracticeKind;
  note: string | null;
};

export type CreatePracticeSlotsInput = {
  date: string;
  times: string[];
  kind: PracticeKind;
  capacity: number;
  note?: string;
};

export type CreatePracticeSlotsResult = {
  created: number;
  skippedPast: number;
  skippedDuplicate: number;
};

export type BookPracticeSlotResult =
  | { ok: true; date: string }
  | {
      ok: false;
      reason: "not-found" | "expired" | "full" | "already-booked";
      date?: string;
    };

type SlotRow = {
  id: string;
  slot_date: string;
  slot_time: string;
  kind: string;
  capacity: number | string;
  note: string | null;
  created_at: Date | string;
};

type BookingRow = {
  id: string;
  slot_id: string;
  account_id: string;
  username: string;
  created_at: Date | string;
};

type MyBookingRow = {
  booking_id: string;
  slot_id: string;
  slot_date: string;
  slot_time: string;
  kind: string;
  note: string | null;
};

type DbState = {
  pool?: Pool;
  schemaPromise?: Promise<void>;
  settingsSchemaPromise?: Promise<void>;
};

const globalForPractice = globalThis as unknown as {
  __sbPracticeDb?: DbState;
};

function getDbState(): DbState {
  if (!globalForPractice.__sbPracticeDb) globalForPractice.__sbPracticeDb = {};
  return globalForPractice.__sbPracticeDb;
}

function getConnectionString(): string | undefined {
  return process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
}

function getPool(): Pool {
  const connectionString = getConnectionString();

  if (!connectionString) {
    throw new StoreUnavailableError("DATABASE_URL is not set");
  }

  const state = getDbState();

  if (!state.pool) {
    const pool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      allowExitOnIdle: true,
    });

    pool.on("error", (error) => {
      console.error("[practice] idle database client error", error);
    });

    state.pool = pool;
  }

  return state.pool;
}

async function ensureSchema(pool: Pool): Promise<void> {
  const state = getDbState();

  if (!state.schemaPromise) {
    state.schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS practice_slots (
          id TEXT PRIMARY KEY,
          slot_date TEXT NOT NULL,
          slot_time TEXT NOT NULL,
          kind TEXT NOT NULL DEFAULT 'practice',
          capacity INTEGER NOT NULL DEFAULT 1,
          note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS practice_slots_unique_idx
        ON practice_slots (slot_date, slot_time, kind)
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS practice_slots_date_idx
        ON practice_slots (slot_date, slot_time)
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS practice_bookings (
          id TEXT PRIMARY KEY,
          slot_id TEXT NOT NULL REFERENCES practice_slots(id) ON DELETE CASCADE,
          account_id TEXT NOT NULL,
          username TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'booked',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS practice_bookings_slot_idx
        ON practice_bookings (slot_id)
      `);

      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS practice_bookings_active_slot_idx
        ON practice_bookings (slot_id, account_id)
        WHERE status = 'booked'
      `);

      // One active booking per account. Expired bookings are cancelled before
      // a new booking is created, so this only limits future duplicates.
      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS practice_bookings_active_account_idx
        ON practice_bookings (account_id)
        WHERE status = 'booked'
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS practice_settings (
          id TEXT PRIMARY KEY,
          default_schedule_seeded_through TEXT
        )
      `);
    })().catch((error) => {
      state.schemaPromise = undefined;
      throw error;
    });
  }

  await state.schemaPromise;
}

async function ensureSettingsSchema(pool: Pool): Promise<void> {
  const state = getDbState();

  if (!state.settingsSchemaPromise) {
    state.settingsSchemaPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS practice_settings (
          id TEXT PRIMARY KEY,
          default_schedule_seeded_through TEXT
        )
      `)
      .then(() => undefined)
      .catch((error) => {
        state.settingsSchemaPromise = undefined;
        throw error;
      });
  }

  await state.settingsSchemaPromise;
}

function createSlotId(): string {
  return `PS-${randomBytes(6).toString("hex").toUpperCase()}`;
}

function createBookingId(): string {
  return `PB-${randomBytes(6).toString("hex").toUpperCase()}`;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function normalizeKind(value: string): PracticeKind {
  return value === "theory" ? "theory" : "practice";
}

function normalizeCapacity(value: number | string): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.min(20, Math.max(1, parsed)) : 1;
}

function getSlotStatus(
  date: string,
  time: string,
  bookedCount: number,
  capacity: number,
): PracticeSlotStatus {
  if (isPracticeSlotPast(date, time)) return "expired";
  if (bookedCount >= capacity) return "full";
  return "available";
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

const DEFAULT_SCHEDULE_ID = "default";
const DEFAULT_SCHEDULE_HORIZON_DAYS = 30;
const DEFAULT_SCHEDULE_MAX_HORIZON_DAYS = 365;

/**
 * Materializes the standard practice schedule (16:00–23:00 every 30 minutes)
 * for every day up to `throughDate`. Seeding is tracked in practice_settings,
 * so slots deleted by an admin are not recreated on the next page load.
 */
export async function ensureDefaultPracticeSchedule(
  throughDate: string,
): Promise<void> {
  const pool = getPool();
  await ensureSchema(pool);
  await ensureSettingsSchema(pool);

  const today = getMoscowDate();
  const maxTarget = addDays(today, DEFAULT_SCHEDULE_MAX_HORIZON_DAYS);
  const target =
    throughDate < today ? today : throughDate > maxTarget ? maxTarget : throughDate;
  const times = getDefaultPracticeTimes();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(
      `
        INSERT INTO practice_settings (id, default_schedule_seeded_through)
        VALUES ($1, NULL)
        ON CONFLICT (id) DO NOTHING
      `,
      [DEFAULT_SCHEDULE_ID],
    );

    const settingsResult = await client.query<{
      default_schedule_seeded_through: string | null;
    }>(
      `
        SELECT default_schedule_seeded_through
        FROM practice_settings
        WHERE id = $1
        FOR UPDATE
      `,
      [DEFAULT_SCHEDULE_ID],
    );

    const seededThrough =
      settingsResult.rows[0]?.default_schedule_seeded_through ?? null;
    // Start with the current week so past days are visible as "Истекло",
    // but never backfill older weeks if the site was inactive for a while.
    const weekStart = startOfWeek(today);
    const nextDate = seededThrough ? addDays(seededThrough, 1) : weekStart;
    const startDate = nextDate > weekStart ? nextDate : weekStart;

    if (startDate <= target) {
      for (let date = startDate; date <= target; date = addDays(date, 1)) {
        const ids = times.map(() => createSlotId());

        await client.query(
          `
            INSERT INTO practice_slots (id, slot_date, slot_time, kind, capacity, note)
            SELECT t.id, $1, t.time, 'practice', 1, NULL
            FROM unnest($2::text[], $3::text[]) AS t(id, time)
            ON CONFLICT (slot_date, slot_time, kind) DO NOTHING
          `,
          [date, ids, times],
        );
      }

      await client.query(
        `
          UPDATE practice_settings
          SET default_schedule_seeded_through = $2
          WHERE id = $1
        `,
        [DEFAULT_SCHEDULE_ID, target],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getPracticeSlots(
  fromDate: string,
  toDate: string,
  accountId?: string,
): Promise<PracticeSlot[]> {
  const pool = getPool();
  await ensureSchema(pool);

  const today = getMoscowDate();

  if (toDate >= today) {
    const seedThrough =
      toDate > addDays(today, DEFAULT_SCHEDULE_HORIZON_DAYS)
        ? toDate
        : addDays(today, DEFAULT_SCHEDULE_HORIZON_DAYS);
    await ensureDefaultPracticeSchedule(seedThrough);
  }

  const slotsResult = await pool.query<SlotRow>(
    `
      SELECT id, slot_date, slot_time, kind, capacity, note, created_at
      FROM practice_slots
      WHERE slot_date >= $1 AND slot_date <= $2
      ORDER BY slot_date, slot_time, created_at
    `,
    [fromDate, toDate],
  );

  if (slotsResult.rows.length === 0) return [];

  const slotIds = slotsResult.rows.map((row) => row.id);
  const bookingsResult = await pool.query<BookingRow>(
    `
      SELECT id, slot_id, account_id, username, created_at
      FROM practice_bookings
      WHERE slot_id = ANY($1::text[]) AND status = 'booked'
      ORDER BY created_at
    `,
    [slotIds],
  );

  const bookingsBySlot = new Map<string, PracticeBooking[]>();

  for (const row of bookingsResult.rows) {
    const booking: PracticeBooking = {
      id: row.id,
      accountId: row.account_id,
      username: row.username,
      createdAt: toIso(row.created_at),
    };
    const list = bookingsBySlot.get(row.slot_id);

    if (list) list.push(booking);
    else bookingsBySlot.set(row.slot_id, [booking]);
  }

  return slotsResult.rows.map((row) => {
    const bookings = bookingsBySlot.get(row.id) ?? [];
    const capacity = normalizeCapacity(row.capacity);
    const myBooking = accountId
      ? bookings.find((booking) => booking.accountId === accountId) ?? null
      : null;

    return {
      id: row.id,
      date: row.slot_date,
      time: row.slot_time,
      kind: normalizeKind(row.kind),
      capacity,
      note: row.note,
      createdAt: toIso(row.created_at),
      bookings,
      bookedCount: bookings.length,
      status: getSlotStatus(row.slot_date, row.slot_time, bookings.length, capacity),
      isMine: myBooking !== null,
      myBookingId: myBooking?.id ?? null,
    };
  });
}

export async function getMyUpcomingPracticeBooking(
  accountId: string,
): Promise<MyPracticeBooking | null> {
  const pool = getPool();
  await ensureSchema(pool);

  const result = await pool.query<MyBookingRow>(
    `
      SELECT
        b.id AS booking_id,
        s.id AS slot_id,
        s.slot_date,
        s.slot_time,
        s.kind,
        s.note
      FROM practice_bookings b
      JOIN practice_slots s ON s.id = b.slot_id
      WHERE b.account_id = $1 AND b.status = 'booked'
      ORDER BY s.slot_date, s.slot_time
    `,
    [accountId],
  );

  const row = result.rows.find(
    (item) => !isPracticeSlotPast(item.slot_date, item.slot_time),
  );

  if (!row) return null;

  return {
    bookingId: row.booking_id,
    slotId: row.slot_id,
    date: row.slot_date,
    time: row.slot_time,
    kind: normalizeKind(row.kind),
    note: row.note,
  };
}

export async function listAdminPracticeSlots(
  fromDate: string,
  days = 30,
): Promise<PracticeSlot[]> {
  return getPracticeSlots(fromDate, addDays(fromDate, Math.max(1, days)));
}

export async function createPracticeSlots(
  input: CreatePracticeSlotsInput,
): Promise<CreatePracticeSlotsResult> {
  const pool = getPool();
  await ensureSchema(pool);

  const client = await pool.connect();
  let created = 0;
  let skippedPast = 0;
  let skippedDuplicate = 0;

  try {
    await client.query("BEGIN");

    const note = input.note?.trim().slice(0, 200) || null;

    for (const time of input.times) {
      if (!isTimeString(time)) continue;

      if (isPracticeSlotPast(input.date, time)) {
        skippedPast += 1;
        continue;
      }

      const result = await client.query(
        `
          INSERT INTO practice_slots (id, slot_date, slot_time, kind, capacity, note)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (slot_date, slot_time, kind) DO NOTHING
        `,
        [
          createSlotId(),
          input.date,
          time,
          input.kind,
          Math.min(20, Math.max(1, input.capacity)),
          note,
        ],
      );

      if ((result.rowCount ?? 0) > 0) created += 1;
      else skippedDuplicate += 1;
    }

    await client.query("COMMIT");
    return { created, skippedPast, skippedDuplicate };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function bookPracticeSlot(
  slotId: string,
  account: { id: string; username: string },
): Promise<BookPracticeSlotResult> {
  const pool = getPool();
  await ensureSchema(pool);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const slotResult = await client.query<SlotRow>(
      `
        SELECT id, slot_date, slot_time, kind, capacity, note, created_at
        FROM practice_slots
        WHERE id = $1
        FOR UPDATE
      `,
      [slotId],
    );

    const slot = slotResult.rows[0];

    if (!slot) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "not-found" };
    }

    if (isPracticeSlotPast(slot.slot_date, slot.slot_time)) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "expired", date: slot.slot_date };
    }

    // Old bookings must not block a new one, and the partial unique index
    // requires expired rows to leave the "booked" state.
    await client.query(
      `
        UPDATE practice_bookings b
        SET status = 'cancelled'
        FROM practice_slots s
        WHERE b.slot_id = s.id
          AND b.account_id = $1
          AND b.status = 'booked'
          AND (s.slot_date || 'T' || s.slot_time || ':00+03:00')::timestamptz <= NOW()
      `,
      [account.id],
    );

    const activeResult = await client.query(
      `
        SELECT 1
        FROM practice_bookings
        WHERE account_id = $1 AND status = 'booked'
        LIMIT 1
      `,
      [account.id],
    );

    if ((activeResult.rowCount ?? 0) > 0) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "already-booked", date: slot.slot_date };
    }

    const countResult = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM practice_bookings
        WHERE slot_id = $1 AND status = 'booked'
      `,
      [slotId],
    );

    const bookedCount = Number.parseInt(countResult.rows[0]?.count ?? "0", 10) || 0;
    const capacity = normalizeCapacity(slot.capacity);

    if (bookedCount >= capacity) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "full", date: slot.slot_date };
    }

    await client.query(
      `
        INSERT INTO practice_bookings (id, slot_id, account_id, username)
        VALUES ($1, $2, $3, $4)
      `,
      [createBookingId(), slotId, account.id, account.username],
    );

    await client.query("COMMIT");
    return { ok: true, date: slot.slot_date };
  } catch (error) {
    await client.query("ROLLBACK");

    if (isUniqueViolation(error)) {
      return { ok: false, reason: "already-booked" };
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function cancelPracticeBooking(
  bookingId: string,
  accountId: string,
): Promise<string | null> {
  const pool = getPool();
  await ensureSchema(pool);

  const result = await pool.query<{ slot_date: string }>(
    `
      UPDATE practice_bookings b
      SET status = 'cancelled'
      FROM practice_slots s
      WHERE b.id = $1
        AND b.account_id = $2
        AND b.slot_id = s.id
        AND b.status = 'booked'
        AND (s.slot_date || 'T' || s.slot_time || ':00+03:00')::timestamptz > NOW()
      RETURNING s.slot_date
    `,
    [bookingId, accountId],
  );

  return result.rows[0]?.slot_date ?? null;
}

export async function cancelPracticeBookingAdmin(
  bookingId: string,
): Promise<string | null> {
  const pool = getPool();
  await ensureSchema(pool);

  const result = await pool.query<{ slot_date: string }>(
    `
      UPDATE practice_bookings b
      SET status = 'cancelled'
      FROM practice_slots s
      WHERE b.id = $1
        AND b.slot_id = s.id
        AND b.status = 'booked'
      RETURNING s.slot_date
    `,
    [bookingId],
  );

  return result.rows[0]?.slot_date ?? null;
}

export async function deletePracticeSlot(slotId: string): Promise<boolean> {
  const pool = getPool();
  await ensureSchema(pool);

  const result = await pool.query("DELETE FROM practice_slots WHERE id = $1", [slotId]);
  return (result.rowCount ?? 0) > 0;
}
