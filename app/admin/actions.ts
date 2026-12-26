"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authenticateAdmin,
  createAdminSession,
  destroyAdminSession,
  getAdminAllowlistedIds,
  isAdminAllowlisted,
  requireAdmin,
} from "@/lib/admin-auth";
import {
  countActiveAdmins,
  deleteAccount,
  getAdminAccount,
  setAccountAdmin,
  setAccountStatus,
  type AccountStatus,
} from "@/lib/accounts";
import { StoreUnavailableError } from "@/lib/errors";
import { consumeRateLimit, getClientKey } from "@/lib/rate-limit";
import { deleteTestForAccount } from "@/lib/tests";

export type LoginState = { error: string } | null;

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const requestHeaders = await headers();
  const rateLimit = consumeRateLimit(
    `admin-login:${getClientKey(requestHeaders)}`,
  );

  if (!rateLimit.allowed) {
    return {
      error: `Слишком много попыток. Повторите через ${Math.ceil(
        rateLimit.retryAfterSeconds / 60,
      )} мин.`,
    };
  }

  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return { error: "Введите логин или ID аккаунта и пароль." };
  }

  const result = await authenticateAdmin(identifier, password);

  if (!result.ok) {
    switch (result.reason) {
      case "unconfigured":
        return {
          error:
            "Вход администратора не настроен. Задайте ADMIN_SESSION_SECRET, а для первого администратора — ADMIN_ACCOUNT_IDS.",
        };
      case "unavailable":
        return {
          error:
            "Хранилище аккаунтов недоступно. Проверьте DATABASE_URL в настройках проекта.",
        };
      case "forbidden":
        return { error: "У этого аккаунта нет доступа к админ-панели." };
      case "blocked":
        return {
          error: "Аккаунт заблокирован. Доступ в админ-панель закрыт.",
        };
      default:
        return { error: "Неверный логин/ID или пароль." };
    }
  }

  await createAdminSession(result.account);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await destroyAdminSession();
  redirect("/account");
}

export async function setAccountStatusAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();

  const id = String(formData.get("id") ?? "");
  const status: AccountStatus =
    formData.get("status") === "blocked" ? "blocked" : "active";

  if (!id) return;

  // Blocking yourself would immediately invalidate the current session and
  // could lock the last administrator out of the panel.
  if (id === session.accountId && status === "blocked") return;

  await setAccountStatus(id, status);
  revalidatePath("/admin", "layout");
}

export async function setAdminRoleAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const makeAdmin = formData.get("isAdmin") === "true";

  if (!id) return;

  const account = await getAdminAccount(id);
  if (!account) return;

  if (!makeAdmin) {
    // An administrator cannot demote themselves. Because the acting admin is
    // always a different active administrator, this also guarantees that at
    // least one administrator remains after every demotion.
    if (id === session.accountId) return;

    // ADMIN_ACCOUNT_IDS is the bootstrap allowlist; it cannot be overridden
    // from the panel.
    if (isAdminAllowlisted(id)) return;

    if (account.isAdmin) {
      const remaining = await countActiveAdmins({
        excludeId: id,
        allowlistedIds: getAdminAllowlistedIds(),
      });

      if (remaining === 0) return;
    }
  }

  await setAccountAdmin(id, makeAdmin);
  revalidatePath("/admin", "layout");
}

export async function deleteAccountAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // Deleting your own account would immediately invalidate the current
  // session. Require another administrator to do it.
  if (id === session.accountId) return;

  try {
    await deleteTestForAccount(id);
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) throw error;
  }

  await deleteAccount(id);
  revalidatePath("/admin", "layout");
  redirect("/admin/accounts");
}
