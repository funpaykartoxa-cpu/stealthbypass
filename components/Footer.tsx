import Link from "next/link";
import { Logo } from "@/components/Logo";

export function Footer({ authed = false }: { authed?: boolean }) {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer__grid">
          <div className="footer__brand">
            <Logo />
            <p className="footer__desc">
              Единый контур для подключения, лицензий и настроек.
              Создай аккаунт — и держи всё под контролем.
            </p>
            <span className="status-pill">Все системы работают</span>
          </div>

          <div className="footer__col">
            <p className="footer__heading">Платформа</p>
            <a href="/#register">Регистрация</a>
            <Link href={authed ? "/account" : "/login"}>
              {authed ? "Личный кабинет" : "Вход в профиль"}
            </Link>
            <Link href="/test">Тесты</Link>
            <Link href="/attestation">Аттестация</Link>
          </div>

          <div className="footer__col">
            <p className="footer__heading">Поддержка</p>
            <a href="mailto:support@stealthbypass.xyz">support@stealthbypass.xyz</a>
            <span className="footer__muted">Ответим в течение 24 часов</span>
            <span className="footer__muted">Круглосуточно</span>
          </div>

          <div className="footer__col">
            <p className="footer__heading">Документы</p>
            <Link href="/rules">Правила для проверяющих</Link>
            <Link href="/terms">Условия использования</Link>
            <Link href="/privacy">Политика конфиденциальности</Link>
          </div>
        </div>

        <div className="footer__bottom">
          <p>© {year} StealthBypass. Все права защищены.</p>
          <p className="mono footer__serial">Узел 01</p>
        </div>

        <div className="footer__wordmark" aria-hidden="true">
          STEALTHBYPASS
        </div>
      </div>
    </footer>
  );
}
