"use client";

import { useActionState, useState } from "react";
import { loginAction, type LoginState } from "@/app/admin/actions";
import { ArrowRight, Eye, EyeOff, Lock, User } from "@/components/icons";

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    null,
  );
  const [showPassword, setShowPassword] = useState(false);

  if (!configured) {
    return (
      <div className="admin-setup">
        <span className="admin-setup__label">Требуется настройка</span>
        <p>
          Вход в админ-панель отключён, пока не задана переменная окружения:
        </p>
        <ul>
          <li>
            <code>ADMIN_SESSION_SECRET</code> — случайный секрет для cookie
          </li>
          <li>
            <code>ADMIN_ACCOUNT_IDS</code> — ID первого администратора через
            запятую (bootstrap-список)
          </li>
        </ul>
        <p className="admin-setup__hint">
          Сначала создайте обычный аккаунт на сайте, затем добавьте его ID в{" "}
          <code>ADMIN_ACCOUNT_IDS</code> в <code>.env.local</code> или в
          настройках проекта на Vercel. Дальше права администратора можно
          выдавать прямо в панели.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="admin-login__form">
      {state?.error ? (
        <p className="admin-alert" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="admin-field">
        <label className="admin-field__label" htmlFor="admin-identifier">
          Логин или ID аккаунта
        </label>
        <div className="admin-field__input">
          <User size={16} />
          <input
            id="admin-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder="operator_01 или SB-XXXXXXXXXXXX"
            suppressHydrationWarning
            required
            disabled={pending}
          />
        </div>
      </div>

      <div className="admin-field">
        <label className="admin-field__label" htmlFor="admin-password">
          Пароль
        </label>
        <div className="admin-field__input">
          <Lock size={16} />
          <input
            id="admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••••••"
            suppressHydrationWarning
            required
            disabled={pending}
          />
        </div>
        <button
          type="button"
          className="admin-field__toggle"
          onClick={() => setShowPassword((value) => !value)}
          aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
        >
          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      <button
        type="submit"
        className="admin-btn admin-btn--primary admin-login__submit"
        disabled={pending}
      >
        {pending ? "Проверяем…" : "Войти в панель"}
        <ArrowRight size={17} />
      </button>

      <p className="admin-login__note">
        Доступ только для аккаунтов с правами администратора. Первый
        администратор задаётся через <code>ADMIN_ACCOUNT_IDS</code>.
      </p>
    </form>
  );
}
