import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/app/admin/login/LoginForm";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isAdminConfigured, getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Вход",
};

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const session = await getAdminSession();
  if (session) redirect("/admin");

  const configured = isAdminConfigured();

  return (
    <main id="main" className="admin-login">
      <div className="admin-login__theme">
        <ThemeToggle />
      </div>
      <div className="admin-login__card">
        <div className="admin-login__brand">
          <Logo />
          <span className="admin-login__tag">Админ-панель</span>
        </div>

        <h1 className="admin-login__title">Вход в панель</h1>
        <p className="admin-login__lead">
          Только для аккаунтов с правами администратора. Используйте имя
          пользователя или ID, указанный при регистрации.
        </p>

        <LoginForm configured={configured} />

        <div className="admin-login__footer">
          <span className="admin-login__footer-links">
            <Link href="/">← На сайт</Link>
            <Link href="/login">Вход в профиль</Link>
          </span>
          <span className="mono">МСК, UTC+3</span>
        </div>
      </div>
    </main>
  );
}
