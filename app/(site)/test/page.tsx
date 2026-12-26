import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startTestAction } from "@/app/(site)/test/actions";
import { TestForm } from "@/app/(site)/test/TestForm";
import { TestReview } from "@/app/(site)/test/TestReview";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  ClipboardCheck,
  Lock,
  Shield,
  Trophy,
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
  TEST_QUESTION_COUNT,
} from "@/lib/test-questions";
import { getTest } from "@/lib/tests";
import {
  TEST_STATUS_DESCRIPTIONS,
  TEST_STATUS_LABELS,
  type TestRecord,
  type TestStatus,
} from "@/lib/test-types";
import { getUserSession } from "@/lib/user-auth";

export const metadata: Metadata = {
  title: "Тест по правилам",
  description: `Проверка знаний правил StealthBypass: ${TEST_QUESTION_COUNT} случайных вопросов, ${TEST_DURATION_MINUTES} минут и оценка администратора.`,
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

type SearchParams = {
  error?: string | string[];
  submitted?: string | string[];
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

function StatusBadge({
  status,
}: {
  status: TestStatus | "not_started";
}) {
  return (
    <span
      className={`test-status test-status--${
        status === "not_started" ? "not-started" : status
      }`}
    >
      {status === "not_started" ? "Не начат" : TEST_STATUS_LABELS[status]}
    </span>
  );
}

function Intro({
  test,
}: {
  test: TestRecord | null;
}) {
  const unlocked = test?.status === "unlocked";
  const previous = unlocked && test.result ? test : null;
  const previousMaxScore = getTestMaxScore(previous?.questionIds);

  return (
    <div className="test-intro">
      <section className="test-panel test-panel--intro" data-reveal>
        <div className="test-panel__head">
          <StatusBadge status={test?.status ?? "not_started"} />
        </div>

        <h2 className="test-panel__title">
          {unlocked ? "Тест разблокирован" : "Проверьте знание регламента"}
        </h2>
        <p className="test-panel__text">
          {unlocked
            ? "Администратор открыл доступ к правилам и повторному прохождению. Новый запуск снова закроет страницу правил."
            : `Ответьте на ${TEST_QUESTION_COUNT} случайных вопросов по правилам для проверяющих. Тест бесплатный, но после запуска страница правил будет закрыта до разблокировки администратором.`}
        </p>

        <div className="test-intro__stats" data-reveal-group>
          <div data-reveal>
            <strong>{TEST_QUESTION_COUNT}</strong>
            <span>вопросов</span>
          </div>
          <div data-reveal>
            <strong>{TEST_DURATION_MINUTES}:00</strong>
            <span>минут</span>
          </div>
          <div data-reveal>
            <strong>{TEST_QUESTION_COUNT}</strong>
            <span>баллов</span>
          </div>
        </div>

        <ul className="test-intro__list" data-reveal-group>
          <li data-reveal>
            <Check size={15} />
            Ответы даются в свободной форме, каждый вопрос стоит до 1 балла.
          </li>
          <li data-reveal>
            <Clock size={15} />
            Таймер запускается сразу после нажатия «Начать тест».
          </li>
          <li data-reveal>
            <Lock size={15} />
            Вернуться к правилам можно только после разблокировки админом.
          </li>
        </ul>

        {previous ? (
          <div
            className={`test-previous${
              previous.result === "passed" ? " is-passed" : " is-failed"
            }`}
            data-reveal
          >
            <span className="test-previous__label">Предыдущая попытка</span>
            <strong>
              {previous.result === "passed" ? "Сдал" : "Не сдал"},{" "}
              {formatScore(previous.totalScore)} / {previousMaxScore}
            </strong>
            <span>
              {previous.gradedAt
                ? `Проверено ${formatDateTime(previous.gradedAt)}`
                : "Оценка сохранена"}
            </span>
          </div>
        ) : null}

        <div className="test-intro__warning" data-reveal>
          <AlertTriangle size={18} />
          <p>
            После запуска теста вы не сможете открыть страницу правил, пока
            администратор не разблокирует тест.
          </p>
        </div>

        <div className="test-intro__actions" data-reveal>
          <form action={startTestAction}>
            <button type="submit" className="btn btn--primary">
              {unlocked ? "Пройти тест заново" : "Начать тест"}
              <ArrowRight size={18} />
            </button>
          </form>
          <Link href="/rules" className="btn btn--ghost">
            Открыть правила
            <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>

      <aside className="test-side" data-reveal-group>
        <div className="test-side__card" data-reveal>
          <span className="test-side__label">Как это работает</span>
          <ol className="test-side__steps">
            <li>
              <span className="mono">01</span>
              <p>
                Запустите тест. На прохождение даётся {TEST_DURATION_MINUTES}{" "}
                минут.
              </p>
            </li>
            <li>
              <span className="mono">02</span>
              <p>Ответьте на вопросы и отправьте ответы.</p>
            </li>
            <li>
              <span className="mono">03</span>
              <p>Администратор выставит баллы 0, 0.5 или 1 за каждый ответ.</p>
            </li>
            <li>
              <span className="mono">04</span>
              <p>После решения «Сдал» или «Не сдал» появится итог.</p>
            </li>
          </ol>
        </div>

        <div className="test-side__note" data-reveal>
          <Shield size={18} />
          <div>
            <h3>Без частичных ответов</h3>
            <p>
              Можно оставить поле пустым, но за такой ответ администратор
              поставит 0 баллов.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

export default async function TestPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await getUserSession();
  if (!session) redirect("/login?error=account-required");

  const params = await searchParams;
  const errorKey = first(params.error);
  const submitted = first(params.submitted) === "1";

  let test: TestRecord | null = null;
  let unavailable = false;

  try {
    test = await getTest(session.accountId);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  const remaining = test?.status === "in_progress" ? getRemainingSeconds(test) : 0;
  const testQuestions = test
    ? getQuestionsForTest(test).map(({ id, prompt }) => ({ id, prompt }))
    : [];
  const testMaxScore = getTestMaxScore(test?.questionIds);
  const errorMessage =
    errorKey === "unavailable"
      ? "Хранилище тестов временно недоступно. Попробуйте позже."
      : errorKey
        ? "Не удалось выполнить действие. Попробуйте ещё раз."
        : null;

  return (
    <section className="test" aria-labelledby="test-title">
      <div className="container test__container">
        <header className="test__head">
          <Link href="/account" className="legal__back">
            ← В профиль
          </Link>
          <h1 className="test__title" id="test-title">
            Тест по правилам
          </h1>
          <p className="test__lead">
            Проверка знаний регламента проверяющих. После запуска доступ к
            странице правил закрывается до решения администратора.
          </p>
        </header>

        {errorMessage ? (
          <p className="test-alert" role="alert" data-reveal>
            {errorMessage}
          </p>
        ) : null}

        {submitted ? (
          <p className="test-alert test-alert--success" role="status" data-reveal>
            Ответы отправлены. Администратор проверит их и выставит баллы.
          </p>
        ) : null}

        {unavailable ? (
          <div className="test-panel test-panel--center" data-reveal>
            <span className="test-panel__icon test-panel__icon--danger">
              <AlertTriangle size={24} />
            </span>
            <h2 className="test-panel__title">Тест временно недоступен</h2>
            <p className="test-panel__text">
              Не удалось подключиться к хранилищу тестов. Попробуйте обновить
              страницу позже.
            </p>
            <Link href="/account" className="btn btn--ghost">
              Вернуться в профиль
            </Link>
          </div>
        ) : !test || test.status === "unlocked" ? (
          <Intro test={test} />
        ) : test.status === "in_progress" ? (
          remaining > 0 ? (
            <>
              <div className="test-active" data-reveal>
                <div>
                  <StatusBadge status={test.status} />
                  <span className="test-active__text">
                    Тест запущен {formatDateTime(test.startedAt)}
                  </span>
                </div>
                <span className="mono test-active__remaining">
                  осталось {formatRemainingTime(remaining)}
                </span>
              </div>
              <TestForm
                expiresAt={test.expiresAt}
                initialRemainingSeconds={remaining}
                questions={testQuestions}
              />
            </>
          ) : (
            <div className="test-panel test-panel--center" data-reveal>
              <span className="test-panel__icon test-panel__icon--warning">
                <Clock size={24} />
              </span>
              <h2 className="test-panel__title">Время вышло</h2>
              <p className="test-panel__text">
                Тест остановлен. Если вы не успели отправить ответы, попросите
                администратора добавить время или разблокировать тест. Если
                администратор добавит время, таймер обновится автоматически.
              </p>
              <div className="test-panel__actions">
                <Link href="/test" className="btn btn--primary">
                  Обновить страницу
                </Link>
                <Link href="/account" className="btn btn--ghost">
                  В профиль
                </Link>
              </div>
            </div>
          )
        ) : test.status === "pending" ? (
          <>
            <div className="test-result-hero is-pending" data-reveal>
              <div className="test-result-hero__status">
                <ClipboardCheck size={34} />
                <h2>Ответы на проверке</h2>
              </div>
              <p className="test-result-hero__text">
                {TEST_STATUS_DESCRIPTIONS.pending} Баллы появятся здесь после
                проверки.
              </p>
              <div className="test-result-hero__meta">
                <span>Отправлено {formatDateTime(test.submittedAt ?? test.startedAt)}</span>
                <span>Попытка {test.attempts}</span>
              </div>
            </div>
            <TestReview test={test} questions={testQuestions} showScores={false} />
            <div className="test-bottom" data-reveal>
              <Link href="/account" className="btn btn--ghost">
                Вернуться в профиль
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className={`test-result-hero is-${test.status}`} data-reveal>
              <div className="test-result-hero__status">
                {test.status === "passed" ? (
                  <Trophy size={38} />
                ) : (
                  <AlertTriangle size={36} />
                )}
                <h2>{test.status === "passed" ? "Тест сдан" : "Тест не сдан"}</h2>
              </div>
              <p className="test-result-hero__text">
                {TEST_STATUS_DESCRIPTIONS[test.status]}
              </p>
              <div className="test-result-hero__score">
                <strong>{formatScore(test.totalScore)}</strong>
                <span>/ {testMaxScore} баллов</span>
              </div>
              <div className="test-result-hero__meta">
                <span>
                  Проверено{" "}
                  {test.gradedAt ? formatDateTime(test.gradedAt) : "—"}
                </span>
                <span>Попытка {test.attempts}</span>
              </div>
            </div>

            <TestReview test={test} questions={testQuestions} showScores />

            <div className="test-bottom" data-reveal>
              <p className="test-bottom__note">
                {test.status === "failed"
                  ? "Чтобы пройти тест заново, попросите администратора разблокировать его."
                  : "Доступ к странице правил откроется после разблокировки администратором."}
              </p>
              <Link href="/account" className="btn btn--ghost">
                Вернуться в профиль
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
