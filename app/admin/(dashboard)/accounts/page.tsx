import Link from "next/link";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { AccountStatusBadge } from "@/components/admin/AccountStatusBadge";
import { AdminRoleBadge } from "@/components/admin/AdminRoleBadge";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import {
  setAccountStatusAction,
  setAdminRoleAction,
} from "@/app/admin/actions";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  KeyIcon,
  Lock,
  Search,
  Shield,
  ShieldOff,
  Users,
} from "@/components/icons";
import {
  listAdminAccounts,
  type ListAdminAccountsResult,
} from "@/lib/accounts";
import { isAdminAllowlisted, requireAdmin } from "@/lib/admin-auth";
import { StoreUnavailableError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

export const metadata = {
  title: "Аккаунты",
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
  status: string;
  page?: number;
}): string {
  const params = new URLSearchParams();

  if (options.query) params.set("q", options.query);
  if (options.status !== "all") params.set("status", options.status);
  if (options.page && options.page > 1) params.set("page", String(options.page));

  const value = params.toString();
  return value ? `/admin/accounts?${value}` : "/admin/accounts";
}

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireAdmin();
  const params = await searchParams;
  const query = first(params.q).trim().slice(0, 80);
  const rawStatus = first(params.status);
  const status =
    rawStatus === "active" || rawStatus === "blocked" ? rawStatus : "all";
  const requestedPage = Number.parseInt(first(params.page), 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  let result: ListAdminAccountsResult | null = null;

  try {
    result = await listAdminAccounts({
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
          title="Аккаунты"
          description="Зарегистрированные пользователи и управление доступом."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  const filters = [
    { value: "all", label: "Все" },
    { value: "active", label: "Активные" },
    { value: "blocked", label: "Заблокированные" },
  ];

  return (
    <>
      <AdminPageHead
        title="Аккаунты"
        description="Поиск по имени или ID, блокировка доступа и управление записями."
        actions={
          <span className="admin-count mono">
            <Users size={15} />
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
            aria-label="Поиск аккаунтов"
            maxLength={80}
          />
          {status !== "all" ? (
            <input type="hidden" name="status" value={status} />
          ) : null}
          <button type="submit" className="admin-btn admin-btn--ghost">
            Найти
          </button>
        </form>

        <nav className="admin-tabs" aria-label="Фильтр по статусу">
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

      {result.accounts.length > 0 ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Аккаунт</th>
                  <th>ID</th>
                  <th>Создан</th>
                  <th>Статус</th>
                  <th>Роль</th>
                  <th>
                    <span className="admin-sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.accounts.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <Link
                        href={`/admin/accounts/${account.id}`}
                        className="admin-account-link"
                      >
                        <span className="admin-account-link__avatar">
                          {account.username.slice(0, 1).toUpperCase()}
                        </span>
                        <span>@{account.username}</span>
                      </Link>
                    </td>
                    <td>
                      <span className="mono admin-table__id">{account.id}</span>
                    </td>
                    <td>
                      <span className="admin-table__date">
                        {formatDateTime(account.createdAt)}
                      </span>
                    </td>
                    <td>
                      <AccountStatusBadge status={account.status} />
                    </td>
                    <td>
                      <AdminRoleBadge
                        isAdmin={account.isAdmin}
                        isAllowlisted={isAdminAllowlisted(account.id)}
                      />
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        {!isAdminAllowlisted(account.id) &&
                        account.id !== session.accountId ? (
                          <form action={setAdminRoleAction}>
                            <input type="hidden" name="id" value={account.id} />
                            <input
                              type="hidden"
                              name="isAdmin"
                              value={account.isAdmin ? "false" : "true"}
                            />
                            <button
                              type="submit"
                              className={`admin-row-action${
                                account.isAdmin
                                  ? " admin-row-action--danger"
                                  : " admin-row-action--success"
                              }`}
                              title={
                                account.isAdmin
                                  ? "Снять права администратора"
                                  : "Выдать права администратора"
                              }
                            >
                              {account.isAdmin ? (
                                <ShieldOff size={14} />
                              ) : (
                                <Shield size={14} />
                              )}
                              <span>
                                {account.isAdmin ? "Снять" : "Админ"}
                              </span>
                            </button>
                          </form>
                        ) : null}
                        {account.id !== session.accountId ? (
                          <form action={setAccountStatusAction}>
                            <input type="hidden" name="id" value={account.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={
                                account.status === "active"
                                  ? "blocked"
                                  : "active"
                              }
                            />
                            <button
                              type="submit"
                              className={`admin-row-action${
                                account.status === "active"
                                  ? " admin-row-action--danger"
                                  : " admin-row-action--success"
                              }`}
                              title={
                                account.status === "active"
                                  ? "Заблокировать"
                                  : "Разблокировать"
                              }
                            >
                              {account.status === "active" ? (
                                <Lock size={14} />
                              ) : (
                                <KeyIcon size={14} />
                              )}
                              <span>
                                {account.status === "active"
                                  ? "Блок"
                                  : "Разблок"}
                              </span>
                            </button>
                          </form>
                        ) : null}
                        <Link
                          href={`/admin/accounts/${account.id}`}
                          className="admin-row-action"
                          title="Открыть аккаунт"
                        >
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
            <nav className="admin-pagination" aria-label="Страницы аккаунтов">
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
            <Search size={22} />
          </span>
          <h2>Ничего не найдено</h2>
          <p>
            {query
              ? "Попробуйте изменить запрос или сбросить фильтры."
              : "В этом разделе пока нет аккаунтов."}
          </p>
          {query || status !== "all" ? (
            <Link href="/admin/accounts" className="admin-btn admin-btn--ghost">
              Сбросить фильтры
            </Link>
          ) : null}
        </div>
      )}
    </>
  );
}
