import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addTestTimeAction,
  unlockTestAction,
} from "@/app/admin/test-actions";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import { TestStatusBadge } from "@/components/admin/TestStatusBadge";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Clock,
  KeyIcon,
} from "@/components/icons";
import { StoreUnavailableError } from "@/lib/errors";
import {
  formatDateTime,
  formatRemainingTime,
  formatScore,
} from "@/lib/format";
import {
  getQuestionsForTest,
  getTestMaxScore,
  TEST_DURATION_MINUTES,
} from "@/lib/test-questions";
import { getAdminTest } from "@/lib/tests";
import {
  TEST_STATUS_DESCRIPTIONS,
  type TestRecord,
} from "@/lib/test-types";
import { TestGradingForm } from "./TestGradingForm";

export const metadata: Metadata = {
  title: "Тест",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  saved?: string | string[];
  time?: string | string[];
  unlocked?: string | string[];
  error?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function getRemainingSeconds(test: TestRecord): number {
  return Math.max(
    0,
    Math.ceil((new Date(test.expiresAt).getTime() - Date.now()) / 1000),
  );
}

function getAlert(params: SearchParams): {
  tone: "success" | "danger";
  message: string;
} | null {
  const error = first(params.error);

  if (error === "store") {
    return {
      tone: "danger",
      message: "Хранилище тестов временно недоступно. Попробуйте позже.",
    };
  }

  if (error === "time") {
    return {
      tone: "danger",
      message:
        "Добавить время можно только тесту, который сейчас проходит пользователь.",
    };
  }

  if (error === "result") {
    return {
      tone: "danger",
      message: "Выберите итоговое решение «Сдал» или «Не сдал».",
    };
  }

  if (error) {
    return {
      tone: "danger",
      message: "Действие недоступно для текущего статуса теста.",
    };
  }

  if (first(params.saved) === "1") {
    return {
      tone: "success",
      message: "Оценки и итоговое решение сохранены.",
    };
  }

  if (first(params.time) === "1") {
    return {
      tone: "success",
      message: "Время теста увеличено.",
    };
  }

  if (first(params.unlocked) === "1") {
    return {
      tone: "success",
      message:
        "Тест разблокирован. Пользователь снова может открыть правила и начать заново.",
    };
  }

  return null;
}

export default async function AdminTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const alert = getAlert(query);

  let test: TestRecord | null = null;
  let storeUnavailable = false;

  try {
    test = await getAdminTest(id);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      storeUnavailable = true;
    } else {
      throw error;
    }
  }

  if (storeUnavailable) {
    return (
      <>
        <Link href="/admin/tests" className="admin-back">
          <ChevronLeft size={14} />
          Назад к тестам
        </Link>
        <AdminPageHead
          title="Тест"
          description="Ответы пользователя, таймер и оценка."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  if (!test) notFound();

  const remaining =
    test.status === "in_progress" ? getRemainingSeconds(test) : 0;
  const expired = test.status === "in_progress" && remaining <= 0;
  const hasScores = test.status === "passed" || test.status === "failed";
  const questions = getQuestionsForTest(test);
  const maxScore = getTestMaxScore(test.questionIds);

  return (
    <>
      <Link href="/admin/tests" className="admin-back">
        <ChevronLeft size={14} />
        Назад к тестам
      </Link>

      <AdminPageHead
        title={`@${test.username}`}
        description="Таймер, разблокировка, ответы пользователя и выставление баллов."
        actions={
          <>
            <Link
              href={`/admin/accounts/${test.accountId}`}
              className="admin-btn admin-btn--ghost"
            >
              Аккаунт
              <ArrowUpRight size={15} />
            </Link>
            <TestStatusBadge status={test.status} />
          </>
        }
      />

      {alert ? (
        <p
          className={`admin-alert admin-alert--${alert.tone}`}
          role={alert.tone === "danger" ? "alert" : "status"}
        >
          {alert.message}
        </p>
      ) : null}

      <div className="admin-test-layout">
        <section className="admin-panel admin-test-info">
          <div className="admin-detail-card__hero">
            <span className="admin-detail-card__avatar">
              {test.username.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <span className="admin-detail-card__label">Имя пользователя</span>
              <strong className="admin-detail-card__username">
                @{test.username}
              </strong>
            </div>
          </div>

          <dl className="admin-detail-list">
            <div>
              <dt>Account ID</dt>
              <dd className="mono">{test.accountId}</dd>
            </div>
            <div>
              <dt>Статус</dt>
              <dd>
                <TestStatusBadge status={test.status} />
              </dd>
            </div>
            <div>
              <dt>Попытка</dt>
              <dd>{test.attempts}</dd>
            </div>
            <div>
              <dt>Начат</dt>
              <dd>{formatDateTime(test.startedAt)}</dd>
            </div>
            <div>
              <dt>Истекает</dt>
              <dd>{formatDateTime(test.expiresAt)}</dd>
            </div>
            <div>
              <dt>Отправлен</dt>
              <dd>
                {test.submittedAt
                  ? formatDateTime(test.submittedAt)
                  : "Ещё не отправлен"}
              </dd>
            </div>
            <div>
              <dt>Проверен</dt>
              <dd>
                {test.gradedAt ? formatDateTime(test.gradedAt) : "Ещё не проверен"}
              </dd>
            </div>
            <div>
              <dt>Баллы</dt>
              <dd>
                {hasScores
                  ? `${formatScore(test.totalScore)} / ${maxScore}`
                  : "—"}
              </dd>
            </div>
          </dl>
        </section>

        <aside className="admin-detail-side">
          <section className="admin-panel admin-test-timer">
            <h2 className="admin-panel__title">Осталось времени</h2>
            <strong
              className={`admin-test-timer__value${
                expired ? " is-expired" : ""
              }`}
            >
              {test.status === "in_progress"
                ? expired
                  ? "00:00"
                  : formatRemainingTime(remaining)
                : "—"}
            </strong>
            <p className="admin-detail-side__text">
              {test.status === "in_progress"
                ? expired
                  ? "Время истекло. Добавьте минуты, чтобы пользователь мог продолжить."
                  : `На тест изначально даётся ${TEST_DURATION_MINUTES} минут. Можно добавить время, пока пользователь проходит тест.`
                : "Таймер доступен только во время прохождения теста."}
            </p>

            {test.status === "in_progress" ? (
              <form action={addTestTimeAction} className="admin-test-time-form">
                <input type="hidden" name="accountId" value={test.accountId} />
                <div className="admin-test-time-buttons">
                  <button
                    type="submit"
                    name="minutes"
                    value="1"
                    className="admin-btn admin-btn--ghost"
                  >
                    +1 мин
                  </button>
                  <button
                    type="submit"
                    name="minutes"
                    value="5"
                    className="admin-btn admin-btn--ghost"
                  >
                    +5 мин
                  </button>
                  <button
                    type="submit"
                    name="minutes"
                    value="10"
                    className="admin-btn admin-btn--ghost"
                  >
                    +10 мин
                  </button>
                </div>
              </form>
            ) : null}
          </section>

          <section className="admin-panel">
            <h2 className="admin-panel__title">Разблокировка</h2>
            <p className="admin-detail-side__text">
              {test.status === "unlocked"
                ? "Тест разблокирован: страница правил открыта, пользователь может начать новую попытку."
                : "Разблокировка откроет пользователю доступ к странице правил и позволит пройти тест заново."}
            </p>

            {test.status === "unlocked" ? (
              <span className="admin-test-unlocked">
                <Check size={16} />
                Доступ открыт
              </span>
            ) : (
              <form action={unlockTestAction}>
                <input type="hidden" name="accountId" value={test.accountId} />
                <button
                  type="submit"
                  className="admin-btn admin-btn--success"
                >
                  <KeyIcon size={16} />
                  Разблокировать тест
                </button>
              </form>
            )}
          </section>

          <section className="admin-panel">
            <h2 className="admin-panel__title">Итог</h2>
            <p className="admin-detail-side__text">
              {TEST_STATUS_DESCRIPTIONS[test.status]}
            </p>
            <div className="admin-test-result-summary">
              <span>Баллы</span>
              <strong>
                {hasScores
                  ? `${formatScore(test.totalScore)} / ${maxScore}`
                  : "—"}
              </strong>
            </div>
            {test.status === "passed" && !test.celebrationSeen ? (
              <p className="admin-test-muted">
                Праздничное окно с частицами появится при следующем входе
                пользователя на сайт.
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <section className="admin-panel admin-test-grading-panel">
        {test.status === "in_progress" ? (
          <div className="admin-test-waiting">
            <span className="admin-test-waiting__icon">
              {expired ? <AlertTriangle size={22} /> : <Clock size={22} />}
            </span>
            <div>
              <h2 className="admin-panel__title">
                {expired ? "Время теста истекло" : "Пользователь ещё проходит тест"}
              </h2>
              <p className="admin-detail-side__text">
                {expired
                  ? "Можно добавить время. Если пользователь не отправит ответы, тест останется в этом статусе."
                  : "Ответы появятся здесь после отправки. Оценка станет доступна сразу после этого."}
              </p>
            </div>
          </div>
        ) : (
          <TestGradingForm
            test={test}
            questions={questions}
            readOnly={test.status === "unlocked"}
          />
        )}
      </section>
    </>
  );
}
