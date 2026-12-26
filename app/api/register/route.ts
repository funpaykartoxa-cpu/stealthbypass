import { NextResponse } from "next/server";
import { createAccount } from "@/lib/accounts";
import { DuplicateAccountError, StoreUnavailableError } from "@/lib/errors";
import { consumeRateLimit, getClientKey } from "@/lib/rate-limit";
import type { RegisterError, RegisterSuccess } from "@/lib/register-types";
import { validateRegistration } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json<T>(data: T, init?: ResponseInit) {
  const response = NextResponse.json(data, init);
  response.headers.set("Cache-Control", "no-store");

  return response;
}

export async function POST(request: Request) {
  const rateLimit = consumeRateLimit(getClientKey(request));

  if (!rateLimit.allowed) {
    const error: RegisterError = {
      ok: false,
      code: "RATE_LIMIT",
      message: "Слишком много попыток. Попробуй чуть позже.",
    };

    return json(error, {
      status: 429,
      headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
    });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    const error: RegisterError = {
      ok: false,
      code: "VALIDATION",
      message: "Не удалось прочитать данные формы.",
    };

    return json(error, { status: 400 });
  }

  const validation = validateRegistration(body);

  if (!validation.ok) {
    const error: RegisterError = {
      ok: false,
      code: "VALIDATION",
      message: "Проверь поля формы.",
      errors: validation.errors,
    };

    return json(error, { status: 422 });
  }

  try {
    const account = await createAccount(validation.data);

    const success: RegisterSuccess = { ok: true, account };

    return json(success, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateAccountError) {
      const payload: RegisterError = {
        ok: false,
        code: "DUPLICATE",
        message: "Это имя пользователя уже занято.",
        errors: { username: "Это имя уже занято." },
      };

      return json(payload, { status: 409 });
    }

    if (error instanceof StoreUnavailableError) {
      console.error("[register] account storage is unavailable:", error.message);

      const payload: RegisterError = {
        ok: false,
        code: "UNAVAILABLE",
        message:
          "Регистрация временно недоступна. Мы уже разбираемся — попробуй позже.",
      };

      return json(payload, { status: 503 });
    }

    console.error("[register] failed to create an account:", error);

    const payload: RegisterError = {
      ok: false,
      code: "SERVER",
      message: "Что-то пошло не так. Попробуй ещё раз через минуту.",
    };

    return json(payload, { status: 500 });
  }
}
