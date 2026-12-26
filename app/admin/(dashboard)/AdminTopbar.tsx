"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/admin/actions";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

const links = [
  { href: "/admin", label: "Обзор", exact: true },
  { href: "/admin/accounts", label: "Аккаунты", exact: false },
  { href: "/admin/tests", label: "Тесты", exact: false },
  { href: "/admin/attestation", label: "Аттестация", exact: false },
];

export function AdminTopbar({
  username,
  today,
}: {
  username: string;
  today: string;
}) {
  const pathname = usePathname();

  function isActive(href: string, exact: boolean) {
    return exact ? pathname === href : pathname.startsWith(href);
  }

  return (
    <header className="admin-topbar">
      <div className="admin-topbar__inner">
        <div className="admin-topbar__brand">
          <Logo />
          <span className="admin-topbar__crumb">Панель</span>
        </div>

        <nav className="admin-topbar__nav" aria-label="Навигация админ-панели">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`admin-topbar__link${
                isActive(link.href, link.exact) ? " is-active" : ""
              }`}
            >
              {link.label}
            </Link>
          ))}
          <a href="/rules" className="admin-topbar__link" target="_blank" rel="noreferrer">
            Правила
          </a>
        </nav>

        <div className="admin-topbar__actions">
          <span className="admin-topbar__date">{today}</span>
          <span className="admin-topbar__user">{username}</span>
          <ThemeToggle />
          <Link href="/" className="admin-topbar__external">
            На сайт
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="admin-logout">
              Выйти
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
