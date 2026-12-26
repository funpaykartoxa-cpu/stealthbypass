import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  deleteAccountAction,
  setAccountStatusAction,
  setAdminRoleAction,
} from "@/app/admin/actions";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { AccountStatusBadge } from "@/components/admin/AccountStatusBadge";
import { AdminRoleBadge } from "@/components/admin/AdminRoleBadge";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import {
  ChevronLeft,
  KeyIcon,
  Lock,
  Shield,
  ShieldOff,
  Trash,
} from "@/components/icons";
import {
  getAdminAccount,
  type AdminAccount,
} from "@/lib/accounts";
import { isAdminAllowlisted, requireAdmin } from "@/lib/admin-auth";
import { StoreUnavailableError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "Аккаунт",
};

export const dynamic = "force-dynamic";

export default async function AdminAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdmin();
  const { id } = await params;
  let account: AdminAccount | null = null;
  let storeUnavailable = false;

  try {
    account = await getAdminAccount(id);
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
        <Link href="/admin/accounts" className="admin-back">
          <ChevronLeft size={14} />
          Назад к аккаунтам
        </Link>
        <AdminPageHead
          title="Аккаунт"
          description="Информация о зарегистрированном пользователе."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  if (!account) notFound();

  const allowlisted = isAdminAllowlisted(account.id);
  const isSelf = session.accountId === account.id;

  return (
    <>
      <Link href="/admin/accounts" className="admin-back">
        <ChevronLeft size={14} />
        Назад к аккаунтам
      </Link>

      <AdminPageHead
        title={`@${account.username}`}
        description="Карточка аккаунта, статус доступа и административные действия."
        actions={
          <div className="admin-badges">
            <AccountStatusBadge status={account.status} />
            <AdminRoleBadge
              isAdmin={account.isAdmin}
              isAllowlisted={allowlisted}
            />
          </div>
        }
      />

      <div className="admin-detail-grid">
        <section className="admin-panel admin-detail-card">
          <div className="admin-detail-card__hero">
            <span className="admin-detail-card__avatar">
              {account.username.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <span className="admin-detail-card__label">Имя пользователя</span>
              <strong className="admin-detail-card__username">
                @{account.username}
              </strong>
            </div>
          </div>

          <dl className="admin-detail-list">
            <div>
              <dt>Account ID</dt>
              <dd className="mono">{account.id}</dd>
            </div>
            <div>
              <dt>Создан</dt>
              <dd>{formatDateTime(account.createdAt)}</dd>
            </div>
            <div>
              <dt>Статус</dt>
              <dd>
                <AccountStatusBadge status={account.status} />
              </dd>
            </div>
            <div>
              <dt>Права</dt>
              <dd>
                <AdminRoleBadge
                  isAdmin={account.isAdmin}
                  isAllowlisted={allowlisted}
                />
              </dd>
            </div>
            <div>
              <dt>Пароль</dt>
              <dd>Хранится в виде scrypt-хеша</dd>
            </div>
          </dl>
        </section>

        <aside className="admin-detail-side">
          <section className="admin-panel">
            <h2 className="admin-panel__title">Доступ</h2>
            <p className="admin-detail-side__text">
              {account.status === "active"
                ? "Аккаунт активен. Блокировка ограничит доступ пользователя после запуска входа."
                : "Аккаунт заблокирован. Разблокируйте его, чтобы восстановить доступ."}
            </p>

            {isSelf ? (
              <p className="admin-test-muted">
                Нельзя заблокировать аккаунт, под которым вы вошли в панель.
              </p>
            ) : (
              <form action={setAccountStatusAction}>
                <input type="hidden" name="id" value={account.id} />
                <input
                  type="hidden"
                  name="status"
                  value={account.status === "active" ? "blocked" : "active"}
                />
                <button
                  type="submit"
                  className={`admin-btn admin-btn--block${
                    account.status === "active" ? "" : " admin-btn--success"
                  }`}
                >
                  {account.status === "active" ? (
                    <>
                      <Lock size={16} />
                      Заблокировать
                    </>
                  ) : (
                    <>
                      <KeyIcon size={16} />
                      Разблокировать
                    </>
                  )}
                </button>
              </form>
            )}
          </section>

          <section className="admin-panel">
            <h2 className="admin-panel__title">Права администратора</h2>
            <p className="admin-detail-side__text">
              {allowlisted
                ? "Доступ выдан через ADMIN_ACCOUNT_IDS. Это bootstrap-список: снять такие права через панель нельзя."
                : account.isAdmin
                  ? "Аккаунт может входить в админ-панель. Права сохраняются, пока их не снимет другой администратор."
                  : "Аккаунт не имеет доступа к админ-панели. Выдайте права, чтобы он мог войти."}
            </p>

            {allowlisted ? (
              <span className="admin-role-status">
                <Shield size={15} />
                Доступ по whitelist
              </span>
            ) : isSelf ? (
              <p className="admin-test-muted">
                Это ваш аккаунт. Снять права с самого себя нельзя — это должен
                сделать другой администратор.
              </p>
            ) : (
              <form action={setAdminRoleAction}>
                <input type="hidden" name="id" value={account.id} />
                <input
                  type="hidden"
                  name="isAdmin"
                  value={account.isAdmin ? "false" : "true"}
                />
                {account.isAdmin ? (
                  <ConfirmSubmit
                    message={`Снять права администратора с @${account.username}?`}
                    className="admin-btn admin-btn--block"
                  >
                    <ShieldOff size={16} />
                    Снять права
                  </ConfirmSubmit>
                ) : (
                  <button type="submit" className="admin-btn admin-btn--success">
                    <Shield size={16} />
                    Выдать права
                  </button>
                )}
              </form>
            )}
          </section>

          <section className="admin-panel admin-danger-zone">
            <div className="admin-danger-zone__head">
              <Shield size={16} />
              <span>Опасная зона</span>
            </div>
            <h2 className="admin-panel__title">Удаление</h2>
            <p className="admin-detail-side__text">
              Удаление аккаунта необратимо. Запись и хеш пароля будут стёрты.
            </p>

            {isSelf ? (
              <p className="admin-test-muted">
                Нельзя удалить аккаунт, под которым вы вошли в панель.
              </p>
            ) : (
              <form action={deleteAccountAction}>
                <input type="hidden" name="id" value={account.id} />
                <ConfirmSubmit
                  message={`Удалить аккаунт @${account.username}? Это действие необратимо.`}
                  className="admin-btn admin-btn--danger"
                >
                  <Trash size={15} />
                  Удалить аккаунт
                </ConfirmSubmit>
              </form>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
