import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/(site)/login/LoginForm";
import { getUserSession, isUserAuthConfigured } from "@/lib/user-auth";

export const metadata: Metadata = {
  title: "Вход в профиль",
  description:
    "Войдите в личный кабинет StealthBypass по имени пользователя или ID аккаунта.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

type SearchParams = {
  error?: string | string[];
  next?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await getUserSession();
  if (session) redirect("/account");

  const params = await searchParams;
  const errorKey = first(params.error);
  const rulesGate = errorKey === "rules-required";
  const requestedNext = first(params.next);
  const next =
    requestedNext.startsWith("/") &&
    !requestedNext.startsWith("//") &&
    !requestedNext.startsWith("/\\")
      ? requestedNext
      : "";
  const errorMessages: Record<string, string> = {
    "account-required": "Сначала создайте аккаунт, чтобы пройти тест.",
    "rules-required":
      "Правила доступны только участникам. Войдите в профиль или создайте аккаунт, чтобы открыть регламент.",
  };
  const initialError = errorMessages[errorKey] ?? null;

  return (
    <section className="auth" aria-labelledby="login-title">
      <div className="auth__card">
        <h1 className="auth__title" id="login-title">
          {rulesGate ? "Сначала войдите" : "Вход в профиль"}
        </h1>
        <p className="auth__lead">
          {rulesGate
            ? "Чтобы открыть правила, войдите в профиль. Если аккаунта ещё нет — создайте его за 40 секунд."
            : "Используйте имя пользователя или ID, указанный при регистрации. Пароль остаётся тем же."}
        </p>

        <LoginForm
          configured={isUserAuthConfigured()}
          initialError={initialError}
          next={next}
        />
      </div>
    </section>
  );
}
