"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { consumeRateLimit, getClientKey } from "@/lib/rate-limit";
import { authenticateUser, createUserSession } from "@/lib/user-auth";

export type UserLoginState = { error: string } | null;

function safeNext(formData: FormData): string {
  const next = String(formData.get("next") ?? "");
  return next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\")
    ? next
    : "/account";
}

export async function loginAction(
  _previousState: UserLoginState,
  formData: FormData,
): Promise<UserLoginState> {
  const requestHeaders = await headers();
  const rateLimit = consumeRateLimit(
    `user-login:${getClientKey(requestHeaders)}`,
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
    return { error: "Введите имя пользователя или ID аккаунта и пароль." };
  }

  if (identifier.length > 80 || password.length > 128) {
    return { error: "Неверное имя пользователя/ID или пароль." };
  }

  const result = await authenticateUser(identifier, password);

  if (!result.ok) {
    switch (result.reason) {
      case "unconfigured":
        return {
          error: "Вход временно недоступен. Попробуйте позже.",
        };
      case "unavailable":
        return {
          error: "Сервис аккаунтов временно недоступен. Попробуйте позже.",
        };
      case "blocked":
        return {
          error: "Аккаунт заблокирован. Обратитесь в поддержку.",
        };
      default:
        return { error: "Неверное имя пользователя/ID или пароль." };
    }
  }

  await createUserSession(result.account);
  redirect(safeNext(formData));
}
