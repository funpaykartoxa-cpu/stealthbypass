import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyAccountId } from "@/app/(site)/account/CopyAccountId";
import {
  logoutUserAction,
  openAdminPanelAction,
} from "@/app/(site)/account/actions";
import { ArrowRight, ArrowUpRight, LogOut, Shield } from "@/components/icons";
import { getAdminAccount } from "@/lib/accounts";
import { hasAdminAccess, isAdminConfigured } from "@/lib/admin-auth";
import { StoreUnavailableError } from "@/lib/errors";
import { getTest } from "@/lib/tests";
import { TEST_STATUS_LABELS, type TestRecord } from "@/lib/test-types";
import { requireUser } from "@/lib/user-auth";

export const metadata: Metadata = {
  title: "Личный кабинет",
  description: "Профиль аккаунта StealthBypass.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  forbidden: "У этого аккаунта нет доступа к админ-панели.",
  blocked: "Аккаунт заблокирован. Доступ в админ-панель закрыт.",
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const session = await requireUser();
  const account = await getAdminAccount(session.accountId);

  if (!account) redirect("/login");

  let test: TestRecord | null = null;

  try {
    test = await getTest(session.accountId);
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) throw error;
  }

  const params = await searchParams;
  const errorKey = typeof params.error === "string" ? params.error : "";
  const errorMessage = errorMessages[errorKey] ?? null;
  const adminAllowed = isAdminConfigured() && hasAdminAccess(account);
  const isActive = account.status === "active";
  const joined = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(account.createdAt));

  return (
    <section className="account" aria-labelledby="account-title">
      <div className="container">
        <div className="account__head">
          <h1 className="account__title" id="account-title">
            Ваш профиль
          </h1>
          <p className="account__lead">
            Здесь собраны данные аккаунта. Отсюда можно открыть админ-панель,
            если вашему аккаунту выданы права администратора.
          </p>
        </div>

        {errorMessage ? (
          <p className="account-alert" role="alert" data-reveal>
            {errorMessage}
          </p>
        ) : null}

        <div className="account__grid" data-reveal-group>
          <article className="account-card" data-reveal>
            <div className="account-card__top">
              <span>Профиль</span>
              <span className={`account-state${isActive ? "" : " is-blocked"}`}>
                {isActive ? "Активен" : "Заблокирован"}
              </span>
            </div>

            <div className="account-card__body">
              <div className="account-profile">
                <div className="account-avatar" aria-hidden="true">
                  @
                </div>
                <div className="account-profile__info">
                  <span className="account-profile__label">Имя пользователя</span>
                  <h2 className="account-profile__name">@{account.username}</h2>
                  <p className="account-profile__meta">
                    Зарегистрирован {joined}
                  </p>
                </div>
              </div>

              <dl className="account-rows" data-reveal-group>
                <div className="account-row" data-reveal>
                  <dt>ID аккаунта</dt>
                  <dd>
                    <code>{account.id}</code>
                  </dd>
                </div>
                <div className="account-row" data-reveal>
                  <dt>Статус</dt>
                  <dd>{isActive ? "Активен" : "Заблокирован"}</dd>
                </div>
                <div className="account-row" data-reveal>
                  <dt>Роль</dt>
                  <dd>{adminAllowed ? "Администратор" : "Пользователь"}</dd>
                </div>
                <div className="account-row" data-reveal>
                  <dt>Дата регистрации</dt>
                  <dd>{joined}</dd>
                </div>
                <div className="account-row" data-reveal>
                  <dt>Тест по правилам</dt>
                  <dd>
                    {test ? TEST_STATUS_LABELS[test.status] : "Не начат"}
                  </dd>
                </div>
              </dl>

              <CopyAccountId id={account.id} />

              <form action={logoutUserAction}>
                <button
                  type="submit"
                  className="btn btn--ghost account__logout"
                >
                  <LogOut size={16} />
                  Выйти из профиля
                </button>
              </form>
            </div>
          </article>

          <aside className="account__side" data-reveal="right">
            {adminAllowed ? (
              <div className="account-admin">
                <span className="account-admin__label">Администратор</span>
                <h2>Админ-панель</h2>
                <p>
                  Вашему аккаунту выданы права администратора. Откройте панель
                  управления — сессия администратора создастся автоматически.
                </p>
                <form action={openAdminPanelAction}>
                  <button
                    type="submit"
                    className="btn btn--primary account-admin__btn"
                  >
                    Открыть админ-панель
                    <ArrowRight size={17} />
                  </button>
                </form>
              </div>
            ) : (
              <div className="account-note">
                <Shield size={18} />
                <div>
                  <h2>Доступ к админ-панели</h2>
                  <p>
                    У этого аккаунта нет прав администратора. Если доступ
                    должен быть, попросите администратора выдать права в
                    панели управления.
                  </p>
                </div>
              </div>
            )}

            <div className="account-links">
              <Link href="/">
                На главную
                <ArrowUpRight size={14} />
              </Link>
              <Link href="/test">
                Тест по правилам
                <ArrowUpRight size={14} />
              </Link>
              <Link href="/rules">
                Правила платформы
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
