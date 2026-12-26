"use server";

import { redirect } from "next/navigation";
import {
  createAdminSession,
  destroyAdminSession,
  hasAdminAccess,
  isAdminConfigured,
} from "@/lib/admin-auth";
import { getAdminAccount } from "@/lib/accounts";
import { destroyUserSession, requireUser } from "@/lib/user-auth";

export async function logoutUserAction(): Promise<void> {
  await destroyUserSession();
  await destroyAdminSession();
  redirect("/");
}

/**
 * Opens an admin session for an account with admin access. The user session is
 * the source of truth here, so an admin cookie alone is not enough.
 */
export async function openAdminPanelAction(): Promise<void> {
  const session = await requireUser();

  if (!isAdminConfigured()) {
    redirect("/account?error=forbidden");
  }

  const account = await getAdminAccount(session.accountId);

  if (!account) {
    await destroyUserSession();
    redirect("/login");
  }

  if (!hasAdminAccess(account)) {
    redirect("/account?error=forbidden");
  }

  if (account.status !== "active") {
    redirect("/account?error=blocked");
  }

  await createAdminSession({
    id: account.id,
    username: account.username,
  });

  redirect("/admin");
}
