import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import {
  AccountNotFoundError,
  DuplicateAccountError,
  StoreUnavailableError,
} from "@/lib/errors";
import { hashPassword } from "@/lib/password";

export type AccountStatus = "active" | "blocked";

export type PublicAccount = {
  id: string;
  username: string;
  createdAt: string;
};

export type AdminAccount = PublicAccount & {
  status: AccountStatus;
  isAdmin: boolean;
};

export type AdminStats = {
  total: number;
  active: number;
  blocked: number;
  last7Days: number;
  trend: Array<{ date: string; count: number }>;
};

export type ListAdminAccountsInput = {
  query?: string;
  status?: AccountStatus | "all";
  page?: number;
  pageSize?: number;
};

export type ListAdminAccountsResult = {
  accounts: AdminAccount[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type AuthAccount = {
  id: string;
  username: string;
  status: AccountStatus;
  isAdmin: boolean;
  passwordHash: string;
};

type StoredAccount = PublicAccount & {
  passwordHash: string;
  status?: AccountStatus;
  isAdmin?: boolean;
};

type AccountRow = {
  id: string;
  username: string;
  created_at: Date | string;
  status?: string | null;
  is_admin?: boolean | null;
};

type AuthRow = AccountRow & {
  password_hash: string;
};

type StatsRow = {
  total: number;
  active: number;
  blocked: number;
  week: number;
};

type TrendRow = {
  day: string;
  count: number;
};

type DbState = {
  pool?: Pool;
  schemaPromise?: Promise<void>;
};

const globalForDb = globalThis as unknown as {
  __sbDb?: DbState;
};

const globalForFiles = globalThis as unknown as {
  __sbFileQueue?: Promise<unknown>;
};

function getDbState(): DbState {
  if (!globalForDb.__sbDb) globalForDb.__sbDb = {};
  return globalForDb.__sbDb;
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
      console.error("[accounts] idle database client error", error);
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
        CREATE TABLE IF NOT EXISTS accounts (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          is_admin BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await pool.query(`
        ALTER TABLE accounts
        ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
      `);

      await pool.query(`
        ALTER TABLE accounts
        ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE
      `);

      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_lower_idx
        ON accounts (LOWER(username))
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS accounts_created_at_idx
        ON accounts (created_at DESC)
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS accounts_status_idx
        ON accounts (status)
      `);
    })().catch((error) => {
      state.schemaPromise = undefined;
      throw error;
    });
  }

  await state.schemaPromise;
}

function createAccountId(): string {
  return `SB-${randomBytes(6).toString("hex").toUpperCase()}`;
}

function normalizeStatus(value: unknown): AccountStatus {
  return value === "blocked" ? "blocked" : "active";
}

function normalizeAdminFlag(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    id: row.id,
    username: row.username,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

function toAdminAccount(row: AccountRow): AdminAccount {
  return {
    ...toPublicAccount(row),
    status: normalizeStatus(row.status),
    isAdmin: normalizeAdminFlag(row.is_admin),
  };
}

function toFileAdminAccount(account: StoredAccount): AdminAccount {
  return {
    id: account.id,
    username: account.username,
    createdAt: account.createdAt,
    status: normalizeStatus(account.status),
    isAdmin: normalizeAdminFlag(account.isAdmin),
  };
}

function getStoreKind(): "postgres" | "file" {
  if (getConnectionString()) return "postgres";

  if (process.env.ACCOUNT_STORE === "file" || process.env.NODE_ENV !== "production") {
    return "file";
  }

  throw new StoreUnavailableError(
    "Account storage is not configured. Set DATABASE_URL in the environment.",
  );
}

function getAccountsFile(): string {
  return (
    process.env.ACCOUNTS_FILE ??
    path.join(process.cwd(), ".data", "accounts.json")
  );
}

async function readFileAccounts(): Promise<StoredAccount[]> {
  try {
    const raw = await fs.readFile(/* turbopackIgnore: true */ getAccountsFile(), "utf8");
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      throw new Error("Account storage file is malformed");
    }

    return parsed as StoredAccount[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeFileAccounts(accounts: StoredAccount[]): Promise<void> {
  const file = getAccountsFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(accounts, null, 2), "utf8");
}

function queueFileWrite<T>(task: () => Promise<T>): Promise<T> {
  if (!globalForFiles.__sbFileQueue) {
    globalForFiles.__sbFileQueue = Promise.resolve();
  }

  const result = globalForFiles.__sbFileQueue.then(task);
  globalForFiles.__sbFileQueue = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
}

function getLastSevenDays(): string[] {
  const now = new Date();
  const days: string[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset),
    );

    days.push(day.toISOString().slice(0, 10));
  }

  return days;
}

function buildTrend(counts: Map<string, number>): Array<{ date: string; count: number }> {
  return getLastSevenDays().map((date) => ({
    date,
    count: counts.get(date) ?? 0,
  }));
}

async function createInPostgres(input: {
  id: string;
  username: string;
  passwordHash: string;
}): Promise<PublicAccount> {
  const pool = getPool();
  await ensureSchema(pool);

  const inserted = await pool.query<AccountRow>(
    `
      INSERT INTO accounts (id, username, password_hash)
      VALUES ($1, $2, $3)
      ON CONFLICT DO NOTHING
      RETURNING id, username, created_at
    `,
    [input.id, input.username, input.passwordHash],
  );

  const row = inserted.rows[0];
  if (row) return toPublicAccount(row);

  const existing = await pool.query<{ username: string }>(
    `
      SELECT username
      FROM accounts
      WHERE LOWER(username) = LOWER($1)
      LIMIT 1
    `,
    [input.username],
  );

  if (existing.rows[0]) {
    throw new DuplicateAccountError("username");
  }

  throw new Error("Account insert failed for an unknown reason");
}

async function createInFile(input: {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
}): Promise<PublicAccount> {
  const accounts = await readFileAccounts();

  const duplicateUsername = accounts.some(
    (account) => account.username.toLowerCase() === input.username.toLowerCase(),
  );
  if (duplicateUsername) throw new DuplicateAccountError("username");

  const account: StoredAccount = {
    id: input.id,
    username: input.username,
    passwordHash: input.passwordHash,
    status: "active",
    isAdmin: false,
    createdAt: input.createdAt,
  };

  accounts.push(account);
  await writeFileAccounts(accounts);

  return {
    id: account.id,
    username: account.username,
    createdAt: account.createdAt,
  };
}

export async function createAccount(input: {
  username: string;
  password: string;
}): Promise<PublicAccount> {
  const store = getStoreKind();
  const passwordHash = await hashPassword(input.password);
  const id = createAccountId();

  if (store === "postgres") {
    return createInPostgres({
      id,
      username: input.username,
      passwordHash,
    });
  }

  return queueFileWrite(() =>
    createInFile({
      id,
      username: input.username,
      passwordHash,
      createdAt: new Date().toISOString(),
    }),
  );
}

/**
 * Looks up an account by username or account ID for authentication.
 * Usernames and IDs are matched case-insensitively.
 */
export async function findAccountForAuth(
  identifier: string,
): Promise<AuthAccount | null> {
  const value = identifier.trim();
  if (!value) return null;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<AuthRow>(
      `
        SELECT id, username, status, is_admin, created_at, password_hash
        FROM accounts
        WHERE id = $1 OR LOWER(username) = LOWER($1)
        LIMIT 1
      `,
      [value.toUpperCase()],
    );

    const row = result.rows[0];
    if (!row) return null;

    return {
      id: row.id,
      username: row.username,
      status: normalizeStatus(row.status),
      isAdmin: normalizeAdminFlag(row.is_admin),
      passwordHash: row.password_hash,
    };
  }

  const accounts = await readFileAccounts();
  const normalized = value.toLowerCase();
  const account = accounts.find(
    (item) =>
      item.id.toLowerCase() === normalized ||
      item.username.toLowerCase() === normalized,
  );

  if (!account) return null;

  return {
    id: account.id,
    username: account.username,
    status: normalizeStatus(account.status),
    isAdmin: normalizeAdminFlag(account.isAdmin),
    passwordHash: account.passwordHash,
  };
}

export async function getAdminStats(): Promise<AdminStats> {
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const [statsResult, trendResult] = await Promise.all([
      pool.query<StatsRow>(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active,
          COUNT(*) FILTER (WHERE status = 'blocked')::int AS blocked,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS week
        FROM accounts
      `),
      pool.query<TrendRow>(`
        SELECT
          TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count
        FROM accounts
        WHERE created_at >= NOW() - INTERVAL '7 days'
        GROUP BY day
      `),
    ]);

    const row = statsResult.rows[0] ?? {
      total: 0,
      active: 0,
      blocked: 0,
      week: 0,
    };
    const counts = new Map(trendResult.rows.map((item) => [item.day, item.count]));

    return {
      total: row.total,
      active: row.active,
      blocked: row.blocked,
      last7Days: row.week,
      trend: buildTrend(counts),
    };
  }

  const accounts = await readFileAccounts();
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const counts = new Map<string, number>();

  for (const account of accounts) {
    const created = new Date(account.createdAt);

    if (created.getTime() >= weekAgo) {
      const day = created.toISOString().slice(0, 10);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  }

  return {
    total: accounts.length,
    active: accounts.filter((account) => normalizeStatus(account.status) === "active").length,
    blocked: accounts.filter((account) => normalizeStatus(account.status) === "blocked").length,
    last7Days: accounts.filter(
      (account) => new Date(account.createdAt).getTime() >= weekAgo,
    ).length,
    trend: buildTrend(counts),
  };
}

export async function listAdminAccounts(
  input: ListAdminAccountsInput = {},
): Promise<ListAdminAccountsResult> {
  const store = getStoreKind();
  const pageSize = Math.min(50, Math.max(1, Math.trunc(input.pageSize ?? 12)));
  const requestedPage = Math.max(1, Math.trunc(input.page ?? 1));
  const search = input.query?.trim().slice(0, 80) ?? "";
  const status = input.status === "active" || input.status === "blocked" ? input.status : "all";

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const conditions: string[] = [];
    const values: unknown[] = [];

    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(username ILIKE $${values.length} OR id ILIKE $${values.length})`,
      );
    }

    if (status !== "all") {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const countResult = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM accounts ${where}`,
      values,
    );
    const total = countResult.rows[0]?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    const listValues = [...values, pageSize, offset];
    const listResult = await pool.query<AccountRow>(
      `
        SELECT id, username, status, is_admin, created_at
        FROM accounts
        ${where}
        ORDER BY created_at DESC
        LIMIT $${values.length + 1}
        OFFSET $${values.length + 2}
      `,
      listValues,
    );

    return {
      accounts: listResult.rows.map(toAdminAccount),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  const accounts = await readFileAccounts();
  const filtered = accounts
    .filter((account) => {
      if (status !== "all" && normalizeStatus(account.status) !== status) return false;
      if (!search) return true;

      const normalized = search.toLowerCase();
      return (
        account.username.toLowerCase().includes(normalized) ||
        account.id.toLowerCase().includes(normalized)
      );
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  return {
    accounts: filtered.slice(offset, offset + pageSize).map(toFileAdminAccount),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getAdminAccount(id: string): Promise<AdminAccount | null> {
  if (!id) return null;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<AccountRow>(
      `
        SELECT id, username, status, is_admin, created_at
        FROM accounts
        WHERE id = $1
        LIMIT 1
      `,
      [id],
    );

    const row = result.rows[0];
    return row ? toAdminAccount(row) : null;
  }

  const accounts = await readFileAccounts();
  const account = accounts.find((item) => item.id === id);

  return account ? toFileAdminAccount(account) : null;
}

export async function setAccountStatus(
  id: string,
  status: AccountStatus,
): Promise<AdminAccount> {
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<AccountRow>(
      `
        UPDATE accounts
        SET status = $2
        WHERE id = $1
        RETURNING id, username, status, is_admin, created_at
      `,
      [id, status],
    );

    const row = result.rows[0];
    if (!row) throw new AccountNotFoundError();
    return toAdminAccount(row);
  }

  return queueFileWrite(async () => {
    const accounts = await readFileAccounts();
    const account = accounts.find((item) => item.id === id);

    if (!account) throw new AccountNotFoundError();

    account.status = status;
    await writeFileAccounts(accounts);

    return toFileAdminAccount(account);
  });
}

export async function setAccountAdmin(
  id: string,
  isAdmin: boolean,
): Promise<AdminAccount> {
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<AccountRow>(
      `
        UPDATE accounts
        SET is_admin = $2
        WHERE id = $1
        RETURNING id, username, status, is_admin, created_at
      `,
      [id, isAdmin],
    );

    const row = result.rows[0];
    if (!row) throw new AccountNotFoundError();
    return toAdminAccount(row);
  }

  return queueFileWrite(async () => {
    const accounts = await readFileAccounts();
    const account = accounts.find((item) => item.id === id);

    if (!account) throw new AccountNotFoundError();

    account.isAdmin = isAdmin;
    await writeFileAccounts(accounts);

    return toFileAdminAccount(account);
  });
}

/**
 * Counts active accounts with admin access, either through the stored flag or
 * through the bootstrap allowlist. Used to protect the last administrator from
 * being demoted by accident.
 */
export async function countActiveAdmins(
  input: {
    excludeId?: string;
    allowlistedIds?: ReadonlySet<string>;
  } = {},
): Promise<number> {
  const excludeId = (input.excludeId ?? "").trim().toUpperCase();
  const allowlistedIds = new Set(
    [...(input.allowlistedIds ?? [])].map((id) => id.trim().toUpperCase()),
  );
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<{ count: number }>(
      `
        SELECT COUNT(*)::int AS count
        FROM accounts
        WHERE status = 'active'
          AND (is_admin = TRUE OR id = ANY($1::text[]))
          AND ($2 = '' OR id <> $2)
      `,
      [[...allowlistedIds], excludeId],
    );

    return result.rows[0]?.count ?? 0;
  }

  const accounts = await readFileAccounts();

  return accounts.filter(
    (account) =>
      account.id.toUpperCase() !== excludeId &&
      normalizeStatus(account.status) === "active" &&
      (normalizeAdminFlag(account.isAdmin) ||
        allowlistedIds.has(account.id.toUpperCase())),
  ).length;
}

export async function deleteAccount(id: string): Promise<void> {
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query(`DELETE FROM accounts WHERE id = $1`, [id]);
    if (result.rowCount === 0) throw new AccountNotFoundError();
    return;
  }

  await queueFileWrite(async () => {
    const accounts = await readFileAccounts();
    const index = accounts.findIndex((item) => item.id === id);

    if (index === -1) throw new AccountNotFoundError();

    accounts.splice(index, 1);
    await writeFileAccounts(accounts);
  });
}
