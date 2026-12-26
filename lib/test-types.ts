export const TEST_STATUSES = [
  "in_progress",
  "pending",
  "passed",
  "failed",
  "unlocked",
] as const;

export type TestStatus = (typeof TEST_STATUSES)[number];

export type TestResult = "passed" | "failed";

export type TestScore = 0 | 0.5 | 1;

export type TestRecord = {
  accountId: string;
  username: string;
  status: TestStatus;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  gradedAt: string | null;
  /** Question IDs selected for this attempt. */
  questionIds: string[];
  answers: Record<string, string>;
  scores: Record<string, TestScore>;
  totalScore: number;
  result: TestResult | null;
  celebrationSeen: boolean;
  attempts: number;
};

export const TEST_STATUS_LABELS: Record<TestStatus, string> = {
  in_progress: "Проходит тест",
  pending: "На проверке",
  passed: "Сдал",
  failed: "Не сдал",
  unlocked: "Разблокирован",
};

export const TEST_STATUS_DESCRIPTIONS: Record<TestStatus, string> = {
  in_progress: "Таймер запущен, страница правил закрыта.",
  pending: "Ответы отправлены и ожидают проверки администратором.",
  passed: "Тест сдан. Администратор может открыть доступ к правилам.",
  failed: "Тест не сдан. Нужна разблокировка администратором.",
  unlocked: "Доступ к правилам открыт, тест можно пройти заново.",
};

export function isTestStatus(value: unknown): value is TestStatus {
  return (
    typeof value === "string" &&
    (TEST_STATUSES as readonly string[]).includes(value)
  );
}

export function isTestResult(value: unknown): value is TestResult {
  return value === "passed" || value === "failed";
}

/**
 * While a test record exists and has not been explicitly unlocked by an
 * administrator, the rules page stays closed for that account.
 */
export function isTestRulesLocked(
  test: Pick<TestRecord, "status"> | null | undefined,
): boolean {
  return Boolean(test && test.status !== "unlocked");
}

export function getTestStatusLabel(status: TestStatus): string {
  return TEST_STATUS_LABELS[status];
}
