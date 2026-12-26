import { promises as fs } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { StoreUnavailableError } from "@/lib/errors";
import {
  getQuestionsForTest,
  pickTestQuestions,
  TEST_DURATION_MINUTES,
  TEST_QUESTION_COUNT,
  TEST_QUESTION_IDS,
} from "@/lib/test-questions";
import {
  isTestResult,
  isTestStatus,
  type TestRecord,
  type TestResult,
  type TestScore,
  type TestStatus,
} from "@/lib/test-types";

export type ListAdminTestsInput = {
  query?: string;
  status?: TestStatus | "all";
  page?: number;
  pageSize?: number;
};

export type ListAdminTestsResult = {
  tests: TestRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

type TestRow = {
  account_id: string;
  username: string;
  status: string;
  started_at: Date | string;
  expires_at: Date | string;
  submitted_at: Date | string | null;
  graded_at: Date | string | null;
  question_ids: unknown;
  answers: unknown;
  scores: unknown;
  total_score: number | string;
  result: string | null;
  celebration_seen: boolean;
  attempts: number | string;
};

type DbState = {
  pool?: Pool;
  schemaPromise?: Promise<void>;
};

const globalForTests = globalThis as unknown as {
  __sbTestDb?: DbState;
  __sbTestFileQueue?: Promise<unknown>;
};

const TEST_COLUMNS = `
  account_id,
  username,
  status,
  started_at,
  expires_at,
  submitted_at,
  graded_at,
  question_ids,
  answers,
  scores,
  total_score,
  result,
  celebration_seen,
  attempts
`;

function getDbState(): DbState {
  if (!globalForTests.__sbTestDb) globalForTests.__sbTestDb = {};
  return globalForTests.__sbTestDb;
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
      console.error("[tests] idle database client error", error);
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
        CREATE TABLE IF NOT EXISTS tests (
          account_id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'in_progress',
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL,
          submitted_at TIMESTAMPTZ,
          graded_at TIMESTAMPTZ,
          question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          answers JSONB NOT NULL DEFAULT '{}'::jsonb,
          scores JSONB NOT NULL DEFAULT '{}'::jsonb,
          total_score NUMERIC(4, 1) NOT NULL DEFAULT 0,
          result TEXT,
          celebration_seen BOOLEAN NOT NULL DEFAULT FALSE,
          attempts INTEGER NOT NULL DEFAULT 1
        )
      `);

      await pool.query(`
        ALTER TABLE tests
        ADD COLUMN IF NOT EXISTS question_ids JSONB NOT NULL DEFAULT '[]'::jsonb
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS tests_status_idx
        ON tests (status)
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS tests_started_at_idx
        ON tests (started_at DESC)
      `);
    })().catch((error) => {
      state.schemaPromise = undefined;
      throw error;
    });
  }

  await state.schemaPromise;
}

function getStoreKind(): "postgres" | "file" {
  if (getConnectionString()) return "postgres";

  if (process.env.ACCOUNT_STORE === "file" || process.env.NODE_ENV !== "production") {
    return "file";
  }

  throw new StoreUnavailableError(
    "Test storage is not configured. Set DATABASE_URL in the environment.",
  );
}

function getTestsFile(): string {
  return (
    process.env.TESTS_FILE ?? path.join(process.cwd(), ".data", "tests.json")
  );
}

async function readFileTests(): Promise<TestRecord[]> {
  try {
    const raw = await fs.readFile(/* turbopackIgnore: true */ getTestsFile(), "utf8");
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      throw new Error("Test storage file is malformed");
    }

    return parsed
      .map((item) => normalizeFileTest(item))
      .filter((item): item is TestRecord => item !== null);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeFileTests(tests: TestRecord[]): Promise<void> {
  const file = getTestsFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(tests, null, 2), "utf8");
}

function queueFileWrite<T>(task: () => Promise<T>): Promise<T> {
  if (!globalForTests.__sbTestFileQueue) {
    globalForTests.__sbTestFileQueue = Promise.resolve();
  }

  const result = globalForTests.__sbTestFileQueue.then(task);
  globalForTests.__sbTestFileQueue = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeStatus(value: unknown): TestStatus {
  return isTestStatus(value) ? value : "in_progress";
}

function normalizeResult(value: unknown): TestResult | null {
  return isTestResult(value) ? value : null;
}

function normalizeScore(value: unknown): TestScore | null {
  if (value === 0 || value === "0") return 0;
  if (value === 0.5 || value === "0.5") return 0.5;
  if (value === 1 || value === "1") return 1;
  return null;
}

function normalizeQuestionIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const ids: string[] = [];

  for (const item of value) {
    if (typeof item !== "string" || !TEST_QUESTION_IDS.has(item)) continue;
    if (ids.includes(item)) continue;
    ids.push(item);
  }

  return ids.slice(0, TEST_QUESTION_COUNT);
}

function normalizeAnswers(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const answers: Record<string, string> = {};

  for (const [key, item] of Object.entries(value)) {
    if (!TEST_QUESTION_IDS.has(key) || typeof item !== "string") continue;
    answers[key] = item.slice(0, 4000);
  }

  return answers;
}

function normalizeScores(value: unknown): Record<string, TestScore> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const scores: Record<string, TestScore> = {};

  for (const [key, item] of Object.entries(value)) {
    if (!TEST_QUESTION_IDS.has(key)) continue;

    const score = normalizeScore(item);
    if (score !== null) scores[key] = score;
  }

  return scores;
}

function gradeScoresForQuestions(
  input: Record<string, TestScore>,
  questionIds: readonly string[],
): { scores: Record<string, TestScore>; totalScore: number } {
  const scores: Record<string, TestScore> = {};

  for (const questionId of questionIds) {
    scores[questionId] = normalizeScore(input[questionId]) ?? 0;
  }

  const totalScore = Object.values(scores).reduce<number>(
    (sum, score) => sum + score,
    0,
  );

  return { scores, totalScore };
}

function sanitizeAnswers(
  input: Record<string, string>,
  questionIds: readonly string[],
): Record<string, string> {
  const answers: Record<string, string> = {};

  for (const questionId of questionIds) {
    if (!TEST_QUESTION_IDS.has(questionId)) continue;
    answers[questionId] = String(input[questionId] ?? "")
      .trim()
      .slice(0, 4000);
  }

  return answers;
}

function toTestRecord(row: TestRow): TestRecord {
  const startedAt = toIso(row.started_at) ?? new Date().toISOString();
  const expiresAt = toIso(row.expires_at) ?? startedAt;

  return {
    accountId: row.account_id,
    username: row.username,
    status: normalizeStatus(row.status),
    startedAt,
    expiresAt,
    submittedAt: toIso(row.submitted_at),
    gradedAt: toIso(row.graded_at),
    questionIds: normalizeQuestionIds(row.question_ids),
    answers: normalizeAnswers(row.answers),
    scores: normalizeScores(row.scores),
    totalScore: Number(row.total_score) || 0,
    result: normalizeResult(row.result),
    celebrationSeen: Boolean(row.celebration_seen),
    attempts: Math.max(1, Number(row.attempts) || 1),
  };
}

function normalizeFileTest(value: unknown): TestRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const record = value as Partial<TestRecord>;
  if (typeof record.accountId !== "string" || typeof record.username !== "string") {
    return null;
  }

  const startedAt = toIso(record.startedAt) ?? new Date().toISOString();
  const expiresAt = toIso(record.expiresAt) ?? startedAt;

  return {
    accountId: record.accountId,
    username: record.username,
    status: normalizeStatus(record.status),
    startedAt,
    expiresAt,
    submittedAt: toIso(record.submittedAt),
    gradedAt: toIso(record.gradedAt),
    questionIds: normalizeQuestionIds(record.questionIds),
    answers: normalizeAnswers(record.answers),
    scores: normalizeScores(record.scores),
    totalScore: Number(record.totalScore) || 0,
    result: normalizeResult(record.result),
    celebrationSeen: Boolean(record.celebrationSeen),
    attempts: Math.max(1, Number(record.attempts) || 1),
  };
}

async function selectTestFromPool(
  pool: Pool,
  accountId: string,
): Promise<TestRecord | null> {
  const result = await pool.query<TestRow>(
    `
      SELECT ${TEST_COLUMNS}
      FROM tests
      WHERE account_id = $1
      LIMIT 1
    `,
    [accountId],
  );

  const row = result.rows[0];
  return row ? toTestRecord(row) : null;
}

export async function getTest(accountId: string): Promise<TestRecord | null> {
  if (!accountId) return null;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);
    return selectTestFromPool(pool, accountId);
  }

  const tests = await readFileTests();
  return tests.find((test) => test.accountId === accountId) ?? null;
}

/**
 * Starts a new attempt. Only accounts without a test or with an explicitly
 * unlocked test can start; in-progress, pending and graded tests stay locked.
 */
export async function startTest(account: {
  id: string;
  username: string;
}): Promise<TestRecord | null> {
  const store = getStoreKind();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + TEST_DURATION_MINUTES * 60 * 1000,
  );
  const questionIds = pickTestQuestions().map((question) => question.id);

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const existing = await selectTestFromPool(pool, account.id);

    if (existing) {
      if (existing.status !== "unlocked") return null;

      const updated = await pool.query<TestRow>(
        `
          UPDATE tests
          SET
            username = $2,
            status = 'in_progress',
            started_at = $3,
            expires_at = $4,
            submitted_at = NULL,
            graded_at = NULL,
            question_ids = $5::jsonb,
            answers = '{}'::jsonb,
            scores = '{}'::jsonb,
            total_score = 0,
            result = NULL,
            celebration_seen = TRUE,
            attempts = attempts + 1
          WHERE account_id = $1 AND status = 'unlocked'
          RETURNING ${TEST_COLUMNS}
        `,
        [
          account.id,
          account.username,
          now,
          expiresAt,
          JSON.stringify(questionIds),
        ],
      );

      const row = updated.rows[0];
      return row ? toTestRecord(row) : null;
    }

    const inserted = await pool.query<TestRow>(
      `
        INSERT INTO tests (
          account_id,
          username,
          status,
          started_at,
          expires_at,
          question_ids,
          answers,
          scores,
          total_score,
          result,
          celebration_seen,
          attempts
        )
        VALUES ($1, $2, 'in_progress', $3, $4, $5::jsonb, '{}'::jsonb, '{}'::jsonb, 0, NULL, TRUE, 1)
        ON CONFLICT (account_id) DO NOTHING
        RETURNING ${TEST_COLUMNS}
      `,
      [
        account.id,
        account.username,
        now,
        expiresAt,
        JSON.stringify(questionIds),
      ],
    );

    const row = inserted.rows[0];
    return row ? toTestRecord(row) : null;
  }

  return queueFileWrite(async () => {
    const tests = await readFileTests();
    const index = tests.findIndex((test) => test.accountId === account.id);
    const existing = index >= 0 ? tests[index] : null;

    if (existing && existing.status !== "unlocked") return null;

    const record: TestRecord = {
      accountId: account.id,
      username: account.username,
      status: "in_progress",
      startedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      submittedAt: null,
      gradedAt: null,
      questionIds,
      answers: {},
      scores: {},
      totalScore: 0,
      result: null,
      celebrationSeen: true,
      attempts: existing ? existing.attempts + 1 : 1,
    };

    if (index >= 0) tests[index] = record;
    else tests.push(record);

    await writeFileTests(tests);
    return record;
  });
}

export async function submitTest(
  accountId: string,
  answers: Record<string, string>,
): Promise<TestRecord | null> {
  if (!accountId) return null;

  const store = getStoreKind();
  const submittedAt = new Date();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const existing = await selectTestFromPool(pool, accountId);

    if (!existing || existing.status !== "in_progress") return null;

    const questionIds = getQuestionsForTest(existing).map(
      (question) => question.id,
    );
    const sanitized = sanitizeAnswers(answers, questionIds);

    const result = await pool.query<TestRow>(
      `
        UPDATE tests
        SET
          status = 'pending',
          submitted_at = $2,
          graded_at = NULL,
          answers = $3::jsonb,
          scores = '{}'::jsonb,
          total_score = 0,
          result = NULL
        WHERE account_id = $1 AND status = 'in_progress'
        RETURNING ${TEST_COLUMNS}
      `,
      [accountId, submittedAt, JSON.stringify(sanitized)],
    );

    const row = result.rows[0];
    return row ? toTestRecord(row) : null;
  }

  return queueFileWrite(async () => {
    const tests = await readFileTests();
    const record = tests.find((test) => test.accountId === accountId);

    if (!record || record.status !== "in_progress") return null;

    const questionIds = getQuestionsForTest(record).map(
      (question) => question.id,
    );

    record.status = "pending";
    record.submittedAt = submittedAt.toISOString();
    record.gradedAt = null;
    record.questionIds = questionIds;
    record.answers = sanitizeAnswers(answers, questionIds);
    record.scores = {};
    record.totalScore = 0;
    record.result = null;

    await writeFileTests(tests);
    return record;
  });
}

export async function addTestTime(
  accountId: string,
  minutes: number,
): Promise<TestRecord | null> {
  if (!accountId) return null;

  const safeMinutes = Math.min(120, Math.max(1, Math.trunc(minutes) || 5));
  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<TestRow>(
      `
        UPDATE tests
        SET expires_at = GREATEST(expires_at, NOW())
          + ($2::int * INTERVAL '1 minute')
        WHERE account_id = $1 AND status = 'in_progress'
        RETURNING ${TEST_COLUMNS}
      `,
      [accountId, safeMinutes],
    );

    const row = result.rows[0];
    return row ? toTestRecord(row) : null;
  }

  return queueFileWrite(async () => {
    const tests = await readFileTests();
    const record = tests.find((test) => test.accountId === accountId);

    if (!record || record.status !== "in_progress") return null;

    const base = Math.max(Date.now(), new Date(record.expiresAt).getTime());
    record.expiresAt = new Date(base + safeMinutes * 60 * 1000).toISOString();

    await writeFileTests(tests);
    return record;
  });
}

export async function unlockTest(accountId: string): Promise<TestRecord | null> {
  if (!accountId) return null;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const result = await pool.query<TestRow>(
      `
        UPDATE tests
        SET status = 'unlocked'
        WHERE account_id = $1
        RETURNING ${TEST_COLUMNS}
      `,
      [accountId],
    );

    const row = result.rows[0];
    return row ? toTestRecord(row) : null;
  }

  return queueFileWrite(async () => {
    const tests = await readFileTests();
    const record = tests.find((test) => test.accountId === accountId);

    if (!record) return null;

    record.status = "unlocked";
    await writeFileTests(tests);
    return record;
  });
}

export async function gradeTest(
  accountId: string,
  scores: Record<string, TestScore>,
  result: TestResult,
): Promise<TestRecord | null> {
  if (!accountId) return null;

  const store = getStoreKind();
  const gradedAt = new Date();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const existing = await selectTestFromPool(pool, accountId);

    if (
      !existing ||
      (existing.status !== "pending" &&
        existing.status !== "passed" &&
        existing.status !== "failed")
    ) {
      return null;
    }

    const questionIds = getQuestionsForTest(existing).map(
      (question) => question.id,
    );
    const graded = gradeScoresForQuestions(scores, questionIds);

    const updated = await pool.query<TestRow>(
      `
        UPDATE tests
        SET
          status = $2,
          scores = $3::jsonb,
          total_score = $4,
          result = $2,
          graded_at = $5,
          celebration_seen = CASE
            WHEN $2 = 'passed' AND status = 'passed' THEN celebration_seen
            WHEN $2 = 'passed' THEN FALSE
            ELSE TRUE
          END
        WHERE account_id = $1
          AND status IN ('pending', 'passed', 'failed')
        RETURNING ${TEST_COLUMNS}
      `,
      [
        accountId,
        result,
        JSON.stringify(graded.scores),
        graded.totalScore,
        gradedAt,
      ],
    );

    const row = updated.rows[0];
    return row ? toTestRecord(row) : null;
  }

  return queueFileWrite(async () => {
    const tests = await readFileTests();
    const record = tests.find((test) => test.accountId === accountId);

    if (
      !record ||
      (record.status !== "pending" &&
        record.status !== "passed" &&
        record.status !== "failed")
    ) {
      return null;
    }

    const questionIds = getQuestionsForTest(record).map(
      (question) => question.id,
    );
    const graded = gradeScoresForQuestions(scores, questionIds);
    const wasPassed = record.status === "passed";

    record.status = result;
    record.result = result;
    record.scores = graded.scores;
    record.totalScore = graded.totalScore;
    record.gradedAt = gradedAt.toISOString();
    record.celebrationSeen =
      result === "passed" ? (wasPassed ? record.celebrationSeen : false) : true;

    await writeFileTests(tests);
    return record;
  });
}

export async function markCelebrationSeen(accountId: string): Promise<void> {
  if (!accountId) return;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    await pool.query(
      `
        UPDATE tests
        SET celebration_seen = TRUE
        WHERE account_id = $1
          AND status = 'passed'
          AND celebration_seen = FALSE
      `,
      [accountId],
    );

    return;
  }

  await queueFileWrite(async () => {
    const tests = await readFileTests();
    const record = tests.find((test) => test.accountId === accountId);

    if (!record || record.status !== "passed" || record.celebrationSeen) return;

    record.celebrationSeen = true;
    await writeFileTests(tests);
  });
}

export async function deleteTestForAccount(accountId: string): Promise<void> {
  if (!accountId) return;

  const store = getStoreKind();

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);
    await pool.query(`DELETE FROM tests WHERE account_id = $1`, [accountId]);
    return;
  }

  await queueFileWrite(async () => {
    const tests = await readFileTests();
    const next = tests.filter((test) => test.accountId !== accountId);

    if (next.length !== tests.length) {
      await writeFileTests(next);
    }
  });
}

export async function listAdminTests(
  input: ListAdminTestsInput = {},
): Promise<ListAdminTestsResult> {
  const store = getStoreKind();
  const pageSize = Math.min(50, Math.max(1, Math.trunc(input.pageSize ?? 12)));
  const requestedPage = Math.max(1, Math.trunc(input.page ?? 1));
  const search = input.query?.trim().slice(0, 80) ?? "";
  const status = isTestStatus(input.status) ? input.status : "all";

  if (store === "postgres") {
    const pool = getPool();
    await ensureSchema(pool);

    const conditions: string[] = [];
    const values: unknown[] = [];

    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(username ILIKE $${values.length} OR account_id ILIKE $${values.length})`,
      );
    }

    if (status !== "all") {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const countResult = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM tests ${where}`,
      values,
    );
    const total = countResult.rows[0]?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    const listValues = [...values, pageSize, offset];
    const listResult = await pool.query<TestRow>(
      `
        SELECT ${TEST_COLUMNS}
        FROM tests
        ${where}
        ORDER BY started_at DESC
        LIMIT $${values.length + 1}
        OFFSET $${values.length + 2}
      `,
      listValues,
    );

    return {
      tests: listResult.rows.map(toTestRecord),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  const tests = await readFileTests();
  const filtered = tests
    .filter((test) => {
      if (status !== "all" && test.status !== status) return false;
      if (!search) return true;

      const normalized = search.toLowerCase();
      return (
        test.username.toLowerCase().includes(normalized) ||
        test.accountId.toLowerCase().includes(normalized)
      );
    })
    .sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  return {
    tests: filtered.slice(offset, offset + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getAdminTest(
  accountId: string,
): Promise<TestRecord | null> {
  return getTest(accountId);
}
