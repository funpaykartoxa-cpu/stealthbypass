"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { loginAction, type UserLoginState } from "@/app/(site)/login/actions";
import { ArrowRight, Eye, EyeOff, Lock, User } from "@/components/icons";

export function LoginForm({
  configured,
  initialError = null,
  next,
}: {
  configured: boolean;
  initialError?: string | null;
  next?: string;
}) {
  const [state, formAction, pending] = useActionState<UserLoginState, FormData>(
    loginAction,
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const error = state?.error ?? initialError;

  if (!configured) {
    return (
      <div className="auth-unavailable">
        <span className="auth-unavailable__label">Вход недоступен</span>
        <p>
          Вход в профиль временно отключён: на сервере не задан секрет
          пользовательской сессии.
        </p>
        <p className="auth-unavailable__hint">
          Администратору нужно добавить <code>USER_SESSION_SECRET</code> в
          переменные окружения проекта.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="auth__form">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {error ? (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="auth-field">
        <label className="auth-field__label" htmlFor="user-identifier">
          Имя пользователя или ID
        </label>
        <div className="auth-field__input">
          <User size={16} />
          <input
            id="user-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder="operator_01 или SB-XXXXXXXXXXXX"
            maxLength={80}
            suppressHydrationWarning
            required
            disabled={pending}
          />
        </div>
      </div>

      <div className="auth-field">
        <label className="auth-field__label" htmlFor="user-password">
          Пароль
        </label>
        <div className="auth-field__input">
          <Lock size={16} />
          <input
            id="user-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••••••"
            maxLength={128}
            suppressHydrationWarning
            required
            disabled={pending}
          />
        </div>
        <button
          type="button"
          className="auth-field__toggle"
          onClick={() => setShowPassword((value) => !value)}
          aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
        >
          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      <button
        type="submit"
        className="btn btn--primary auth__submit"
        disabled={pending}
      >
        {pending ? (
          <>
            <span className="spinner" aria-hidden="true" />
            Проверяем…
          </>
        ) : (
          <>
            Войти в профиль
            <ArrowRight size={18} />
          </>
        )}
      </button>

      <p className="auth__note">
        Используйте тот же логин и пароль, что указывали при регистрации.
      </p>

      <div className="auth__footer">
        <span>Нет аккаунта?</span>
        <Link href="/#register">Создать аккаунт</Link>
      </div>
    </form>
  );
}
