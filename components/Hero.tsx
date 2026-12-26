import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "@/components/icons";

const guestLinks = [
  { href: "/rules", label: "Правила" },
  { href: "/test", label: "Тесты" },
  { href: "/attestation", label: "Практика" },
  { href: "/login", label: "Вход" },
];

const memberLinks = [
  { href: "/rules", label: "Правила" },
  { href: "/test", label: "Тесты" },
  { href: "/attestation", label: "Практика" },
  { href: "/account", label: "Профиль" },
];

export function Hero({ authed = false }: { authed?: boolean }) {
  const quickLinks = authed ? memberLinks : guestLinks;

  return (
    <section className="hero" id="top">
      <div className="hero__media" aria-hidden="true" />

      <div className="container hero__inner">
        <div className="hero__content">
          <h1 className="hero__title">
            <span>Всё под</span>
            <span>контролем.</span>
            <em>Без следов.</em>
          </h1>

          <p className="hero__desc">
            StealthBypass собирает подключение, лицензии и настройки в одном
            закрытом мире. Один аккаунт — полный контроль над инфраструктурой.
          </p>

          <div className="hero__actions">
            <a href={authed ? "/account" : "#register"} className="btn btn--primary">
              {authed ? "Личный кабинет" : "Создать аккаунт"}
              <ArrowUpRight size={18} />
            </a>
            <a href="/rules" className="btn btn--ghost">
              Правила проверяющих
              <ArrowRight size={17} />
            </a>
          </div>

          <dl className="hero__facts">
            <div>
              <dt>До аккаунта</dt>
              <dd>40 секунд</dd>
            </div>
            <div>
              <dt>Старт</dt>
              <dd>без карты</dd>
            </div>
            <div>
              <dt>Профиль</dt>
              <dd>круглосуточно</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="container hero__foot">
        <nav className="hero__routes" aria-label="Быстрый доступ">
          {quickLinks.map((link, index) => (
            <Link href={link.href} className="hero__route" key={link.href}>
              <span className="hero__route-index mono">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="hero__route-label">{link.label}</span>
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </nav>

        <p className="hero__credit">
          <span className="hero__credit-item hero__credit-item--night">
            Фото:{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Night_(205566461).jpeg"
              target="_blank"
              rel="noreferrer"
            >
              Ioan Sendroiu
            </a>{" "}
            / Wikimedia Commons, CC0
          </span>
          <span className="hero__credit-item hero__credit-item--day">
            Фото:{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Lago-di-braies-italia-adrian-stanica.jpg"
              target="_blank"
              rel="noreferrer"
            >
              Adrianstanica.ro
            </a>{" "}
            / Wikimedia Commons,{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
          </span>
        </p>
      </div>
    </section>
  );
}
