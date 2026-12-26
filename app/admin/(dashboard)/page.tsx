import Link from "next/link";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { AccountStatusBadge } from "@/components/admin/AccountStatusBadge";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import {
  Activity,
  ArrowUpRight,
  Check,
  Lock,
  Users,
} from "@/components/icons";
import {
  getAdminStats,
  listAdminAccounts,
  type AdminStats,
  type ListAdminAccountsResult,
} from "@/lib/accounts";
import { StoreUnavailableError } from "@/lib/errors";
import { formatDateTime, formatDay, formatNumber } from "@/lib/format";

export const metadata = {
  title: "Обзор",
};

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  let stats: AdminStats | null = null;
  let recent: ListAdminAccountsResult | null = null;

  try {
    [stats, recent] = await Promise.all([
      getAdminStats(),
      listAdminAccounts({ pageSize: 5 }),
    ]);
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) throw error;
  }

  if (!stats || !recent) {
    return (
      <>
        <AdminPageHead
          title="Обзор"
          description="Сводка по аккаунтам и последние регистрации."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  const maxTrend = Math.max(1, ...stats.trend.map((day) => day.count));
  const cards = [
    {
      label: "Всего аккаунтов",
      value: stats.total,
      hint: "за всё время",
      icon: Users,
      tone: "default" as const,
    },
    {
      label: "Активные",
      value: stats.active,
      hint: "доступ открыт",
      icon: Check,
      tone: "success" as const,
    },
    {
      label: "Заблокированы",
      value: stats.blocked,
      hint: "доступ ограничен",
      icon: Lock,
      tone: "danger" as const,
    },
    {
      label: "За 7 дней",
      value: stats.last7Days,
      hint: "новых регистраций",
      icon: Activity,
      tone: "accent" as const,
    },
  ];

  return (
    <>
      <AdminPageHead
        title="Обзор"
        description="Сводка по аккаунтам, динамика регистраций и последние записи."
        actions={
          <Link href="/admin/accounts" className="admin-btn admin-btn--primary">
            Все аккаунты
            <ArrowUpRight size={16} />
          </Link>
        }
      />

      <section className="admin-stats" aria-label="Статистика аккаунтов">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              className={`admin-stat admin-stat--${card.tone}`}
              key={card.label}
            >
              <div className="admin-stat__top">
                <span className="mono admin-stat__label">{card.label}</span>
                <span className="admin-stat__icon">
                  <Icon size={17} />
                </span>
              </div>
              <span className="admin-stat__value">{formatNumber(card.value)}</span>
              <span className="admin-stat__hint">{card.hint}</span>
            </article>
          );
        })}
      </section>

      <div className="admin-overview-grid">
        <section className="admin-panel admin-chart-panel">
          <div className="admin-panel__head">
            <div>
              <h2 className="admin-panel__title">Регистрации</h2>
            </div>
            <span className="admin-chart-panel__total mono">
              {formatNumber(stats.last7Days)} за неделю
            </span>
          </div>

          <div className="admin-chart" role="img" aria-label="График регистраций за 7 дней">
            {stats.trend.map((day) => (
              <div className="admin-chart__col" key={day.date}>
                <span className="admin-chart__value mono">{day.count}</span>
                <div className="admin-chart__track">
                  <span
                    className="admin-chart__bar"
                    style={{
                      height: day.count
                        ? `${Math.max(8, (day.count / maxTrend) * 100)}%`
                        : "4px",
                    }}
                  />
                </div>
                <span className="admin-chart__label mono">{formatDay(day.date)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-panel admin-recent">
          <div className="admin-panel__head">
            <div>
              <h2 className="admin-panel__title">Последние</h2>
            </div>
            <Link href="/admin/accounts" className="admin-panel__link">
              Все
              <ArrowUpRight size={13} />
            </Link>
          </div>

          {recent.accounts.length > 0 ? (
            <ul className="admin-recent__list">
              {recent.accounts.map((account) => (
                <li key={account.id}>
                  <Link
                    href={`/admin/accounts/${account.id}`}
                    className="admin-recent__item"
                  >
                    <span className="admin-recent__avatar">
                      {account.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="admin-recent__info">
                      <strong>@{account.username}</strong>
                      <span className="mono">{formatDateTime(account.createdAt)}</span>
                    </span>
                    <AccountStatusBadge status={account.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-empty admin-empty--compact">
              Пока нет зарегистрированных аккаунтов.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
