"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  ArrowRight,
  ArrowUpRight,
  Close,
  Menu,
  User,
} from "@/components/icons";

const links = [
  { href: "/rules", label: "Правила" },
  { href: "/test", label: "Тесты" },
  { href: "/attestation", label: "Аттестация" },
];

type NavUser = {
  username: string;
};

export function Nav({ user }: { user: NavUser | null }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.body.classList.add("menu-open");
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.classList.remove("menu-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="nav container">
        <Logo />

        <nav className="nav__links" aria-label="Основная навигация">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav__link${link.href === pathname ? " is-active" : ""}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="nav__actions">
          <span className="status-pill nav__status">Системы в норме</span>
          <ThemeToggle />
          {user ? (
            <Link
              href="/account"
              className="btn btn--ghost btn--sm nav__login nav__profile"
            >
              <User size={15} />
              <span className="nav__profile-name">{user.username}</span>
            </Link>
          ) : (
            <Link href="/login" className="btn btn--ghost btn--sm nav__login">
              Войти
            </Link>
          )}
          {user ? null : (
            <Link href="/#register" className="btn btn--primary btn--sm nav__cta">
              Создать аккаунт
              <ArrowUpRight size={16} />
            </Link>
          )}

          <button
            type="button"
            className="menu-toggle"
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <Close size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        className={`mobile-menu${open ? " is-open" : ""}`}
        hidden={!open}
      >
        <nav className="mobile-menu__inner container" aria-label="Мобильная навигация">
          {links.map((link, index) => (
            <Link
              key={link.href}
              href={link.href}
              className={`mobile-menu__link${link.href === pathname ? " is-active" : ""}`}
              onClick={() => setOpen(false)}
            >
              <span className="mono">0{index + 1}</span>
              {link.label}
            </Link>
          ))}
          <ThemeToggle variant="wide" />
          <Link
            href={user ? "/account" : "/login"}
            className="btn btn--ghost mobile-menu__cta mobile-menu__cta--ghost"
            onClick={() => setOpen(false)}
          >
            {user ? "Мой профиль" : "Войти"}
            <ArrowRight size={18} />
          </Link>
          {user ? null : (
            <Link
              href="/#register"
              className="btn btn--primary mobile-menu__cta"
              onClick={() => setOpen(false)}
            >
              Создать аккаунт
              <ArrowUpRight size={18} />
            </Link>
          )}
          <div className="mobile-menu__meta">
            <span>Системы в норме</span>
            <span className="mono">МСК, UTC+3</span>
          </div>
        </nav>
      </div>
    </header>
  );
}
