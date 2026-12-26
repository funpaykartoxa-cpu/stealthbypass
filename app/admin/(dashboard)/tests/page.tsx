import Link from "next/link";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import { TestStatusBadge } from "@/components/admin/TestStatusBadge";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Search,
} from "@/components/icons";
import { StoreUnavailableError } from "@/lib/errors";
import {
  formatDateTime,
  formatRemainingTime,
  formatScore,
} from "@/lib/format";
import { getTestMaxScore } from "@/lib/test-questions";
import {
  listAdminTests,
  type ListAdminTestsResult,
} from "@/lib/tests";
import {
  isTestStatus,
  type TestRecord,
  type TestStatus,
} from "@/lib/test-types";

export const metadata = {
  title: "Тесты",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function buildHref(options: {
  query: string;
  status: TestStatus | "all";
  page?: number;
}): string {
  const params = new URLSearchParams();

  if (options.query) params.set("q", options.query);
  if (options.status !== "all") params.set("status", options.status);
  if (options.page && options.page > 1) params.set("page", String(options.page));

  const value = params.toString();
  return value ? `/admin/tests?${value}` : "/admin/tests";
}

function remainingLabel(test: TestRecord): string {
  if (test.status !== "in_progress") return "—";

  const remaining = new Date(test.expiresAt).getTime() - Date.now();
  if (remaining <= 0) return "Истекло";

  return formatRemainingTime(Math.ceil(remaining / 1000));
}

function scoreLabel(test: TestRecord): string {
  if (test.status !== "passed" && test.status !== "failed") return "—";

  return `${formatScore(test.totalScore)} / ${getTestMaxScore(test.questionIds)}`;
}

export default async function AdminTestsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = first(params.q).trim().slice(0, 80);
  const rawStatus = first(params.status);
  const status: TestStatus | "all" = isTestStatus(rawStatus)
    ? rawStatus
    : "all";
  const requestedPage = Number.parseInt(first(params.page), 10);
  const page =
    Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  let result: ListAdminTestsResult | null = null;

  try {
    result = await listAdminTests({
      query,
      status,
      page,
      pageSize: 12,
    });
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) throw error;
  }

  if (!result) {
    return (
      <>
        <AdminPageHead
          title="Тесты"
          description="Прохождения теста по правилам, таймеры и проверка ответов."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  const filters: Array<{ value: TestStatus | "all"; label: string }> = [
    { value: "all", label: "Все" },
    { value: "in_progress", label: "Проходят" },
    { value: "pending", label: "На проверке" },
    { value: "passed", label: "Сдали" },
    { value: "failed", label: "Не сдали" },
    { value: "unlocked", label: "Разблокированы" },
  ];

  return (
    <>
      <AdminPageHead
        title="Тесты"
        description="Таймеры, ответы и оценка теста по правилам. Баллы выставляются от 0 до 1 за каждый вопрос."
        actions={
          <span className="admin-count mono">
            <ClipboardCheck size={15} />
            {result.total} всего
          </span>
        }
      />

      <div className="admin-toolbar">
        <form className="admin-search" method="get">
          <span className="admin-search__icon">
            <Search size={16} />
          </span>
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Поиск по имени или ID…"
            aria-label="Поиск тестов"
            maxLength={80}
          />
          {status !== "all" ? (
            <input type="hidden" name="status" value={status} />
          ) : null}
          <button type="submit" className="admin-btn admin-btn--ghost">
            Найти
          </button>
        </form>

        <nav className="admin-tabs" aria-label="Фильтр по статусу теста">
          {filters.map((filter) => (
            <Link
              key={filter.value}
              href={buildHref({ query, status: filter.value })}
              className={`admin-tab${status === filter.value ? " is-active" : ""}`}
            >
              {filter.label}
            </Link>
          ))}
        </nav>
      </div>

      {result.tests.length > 0 ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Пользователь</th>
                  <th>Статус</th>
                  <th>Осталось</th>
                  <th>Начат</th>
                  <th>Баллы</th>
                  <th>
                    <span className="admin-sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.tests.map((test) => (
                  <tr key={test.accountId}>
                    <td>
                      <Link
                        href={`/admin/tests/${test.accountId}`}
                        className="admin-account-link"
                      >
                        <span className="admin-account-link__avatar">
                          {test.username.slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          @{test.username}
                          <span className="mono admin-test-row__id">
                            {test.accountId}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <TestStatusBadge status={test.status} />
                    </td>
                    <td>
                      <span
                        className={`mono admin-test-row__remaining${
                          test.status === "in_progress" &&
                          remainingLabel(test) === "Истекло"
                            ? " is-expired"
                            : ""
                        }`}
                      >
                        {remainingLabel(test)}
                      </span>
                    </td>
                    <td>
                      <span className="admin-table__date">
                        {formatDateTime(test.startedAt)}
                      </span>
                    </td>
                    <td>
                      <span className="mono admin-test-row__score">
                        {scoreLabel(test)}
                      </span>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <Link
                          href={`/admin/tests/${test.accountId}`}
                          className="admin-row-action"
                          title="Открыть тест"
                        >
                          Проверить
                          <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.totalPages > 1 ? (
            <nav className="admin-pagination" aria-label="Страницы тестов">
              {result.page > 1 ? (
                <Link
                  href={buildHref({
                    query,
                    status,
                    page: result.page - 1,
                  })}
                  className="admin-page-link"
                >
                  <ChevronLeft size={15} />
                  Назад
                </Link>
              ) : (
                <span className="admin-page-link is-disabled">
                  <ChevronLeft size={15} />
                  Назад
                </span>
              )}

              <span className="mono admin-pagination__status">
                {result.page} / {result.totalPages}
              </span>

              {result.page < result.totalPages ? (
                <Link
                  href={buildHref({
                    query,
                    status,
                    page: result.page + 1,
                  })}
                  className="admin-page-link"
                >
                  Вперёд
                  <ChevronRight size={15} />
                </Link>
              ) : (
                <span className="admin-page-link is-disabled">
                  Вперёд
                  <ChevronRight size={15} />
                </span>
              )}
            </nav>
          ) : null}
        </>
      ) : (
        <div className="admin-empty">
          <span className="admin-empty__icon">
            <ClipboardCheck size={22} />
          </span>
          <h2>Тестов пока нет</h2>
          <p>
            {query || status !== "all"
              ? "Попробуйте изменить запрос или сбросить фильтры."
              : "Как только пользователь начнёт тест по правилам, он появится здесь."}
          </p>
          {query || status !== "all" ? (
            <Link href="/admin/tests" className="admin-btn admin-btn--ghost">
              Сбросить фильтры
            </Link>
          ) : null}
        </div>
      )}
    </>
  );
}
