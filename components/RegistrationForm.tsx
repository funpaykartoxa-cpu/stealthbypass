"use client";

import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Shield,
} from "@/components/icons";
import type { RegisterResponse, RegisterSuccess } from "@/lib/register-types";
import type { RegistrationField, RegistrationFieldErrors } from "@/lib/validation";
import { validateRegistration } from "@/lib/validation";

type FormValues = {
  username: string;
  password: string;
  passwordConfirm: string;
  terms: boolean;
};

const initialValues: FormValues = {
  username: "",
  password: "",
  passwordConfirm: "",
  terms: false,
};

const fieldOrder: RegistrationField[] = [
  "username",
  "password",
  "passwordConfirm",
  "terms",
];

const strengthLabels = ["", "Слабый", "Средний", "Надёжный", "Отличный"];

function getPasswordStrength(password: string): number {
  if (!password) return 0;

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (
    /[A-Za-zА-Яа-я]/.test(password) &&
    /\d/.test(password)
  ) {
    score += 1;
  }
  if (/[^A-Za-zА-Яа-я0-9]/.test(password)) score += 1;

  return Math.max(1, Math.min(4, score));
}

function fieldId(field: RegistrationField): string {
  return field === "terms" ? "reg-terms" : `reg-${field}`;
}

export function RegistrationForm() {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<RegistrationFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [account, setAccount] = useState<RegisterSuccess["account"] | null>(null);
  const [copied, setCopied] = useState(false);

  const strength = getPasswordStrength(values.password);

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setFormError(null);

    setErrors((previous) => {
      if (!previous[field as RegistrationField]) return previous;
      const next = { ...previous };
      delete next[field as RegistrationField];
      return next;
    });
  }

  function validateField(field: RegistrationField) {
    const result = validateRegistration(values);

    setErrors((previous) => {
      const next = { ...previous };
      const message = result.ok ? undefined : result.errors[field];

      if (message) next[field] = message;
      else delete next[field];

      return next;
    });
  }

  function focusField(field: RegistrationField) {
    const element = document.getElementById(fieldId(field));
    element?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const validation = validateRegistration(values);

    if (!validation.ok) {
      setErrors(validation.errors);
      const firstInvalid = fieldOrder.find((field) => validation.errors[field]);
      if (firstInvalid) focusField(firstInvalid);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      let payload: RegisterResponse | null = null;

      try {
        payload = (await response.json()) as RegisterResponse;
      } catch {
        payload = null;
      }

      if (!response.ok || !payload || payload.ok === false) {
        if (payload && payload.ok === false) {
          if (payload.errors) {
            setErrors(payload.errors);
            const firstInvalid = fieldOrder.find(
              (field) => payload.errors?.[field],
            );
            if (firstInvalid) {
              window.requestAnimationFrame(() => focusField(firstInvalid));
            }
          }
          setFormError(payload.message);
        } else {
          setFormError("Не удалось создать аккаунт. Попробуй ещё раз.");
        }

        return;
      }

      setAccount(payload.account);
      setValues(initialValues);
    } catch {
      setFormError("Нет связи с сервером. Проверь подключение и попробуй снова.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyAccountId() {
    if (!account) return;

    try {
      await navigator.clipboard.writeText(account.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (account) {
    return (
      <div className="register-card register-card--success" role="status">
        <div className="register-card__top">
          <span className="mono">Аккаунт создан</span>
          <span className="register-card__secure">
            <Shield size={12} />
            Готово
          </span>
        </div>

        <div className="register-success">
          <div className="register-success__icon" aria-hidden="true">
            <svg viewBox="0 0 52 52" fill="none">
              <circle cx="26" cy="26" r="24" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
              <path
                className="register-success__check"
                d="m15 27 7.5 7.5L38 18"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <h3>Добро пожаловать в систему.</h3>
          <p>
            Аккаунт <strong>@{account.username}</strong> создан. Сохрани
            идентификатор — он пригодится при обращении в поддержку.
          </p>

          <div className="receipt">
            <div className="receipt__row">
              <span className="mono">ID аккаунта</span>
              <code>{account.id}</code>
            </div>
            <div className="receipt__row">
              <span className="mono">Имя</span>
              <code>@{account.username}</code>
            </div>
            <div className="receipt__row">
              <span className="mono">Статус</span>
              <span className="receipt__active">Активен</span>
            </div>
          </div>

          <button type="button" className="btn btn--ghost receipt__copy" onClick={copyAccountId}>
            <Copy size={16} />
            {copied ? "Скопировано" : "Скопировать ID"}
          </button>

          <div className="register-success__actions">
            <a href="/login" className="btn btn--primary register-success__login">
              Войти в профиль
              <ArrowRight size={16} />
            </a>
            <a href="#top" className="register-success__back">
              Вернуться на главную
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="register-card">
      <div className="register-card__top">
        <span className="mono">Регистрация</span>
        <span className="register-card__secure">
          <Lock size={12} />
          TLS 1.3
        </span>
      </div>

      <div className="register-card__inner">
        <div className="register-card__head">
          <h3>Создание аккаунта</h3>
          <p>
            Заполни форму — доступ активируется сразу после регистрации.
          </p>
        </div>

        <form className="register-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="reg-username">Имя пользователя</label>
            <div className={`input${errors.username ? " is-invalid" : ""}`}>
              <span className="input__prefix mono">@</span>
              <input
                id="reg-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="operator_01"
                maxLength={20}
                value={values.username}
                onChange={(event) => updateField("username", event.target.value)}
                onBlur={() => validateField("username")}
                aria-invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? "reg-username-error" : undefined}
                suppressHydrationWarning
                required
              />
            </div>
            {errors.username ? (
              <p className="field__error" id="reg-username-error">
                {errors.username}
              </p>
            ) : (
              <p className="field__hint">От 3 до 20 символов: латиница, цифры и _</p>
            )}
          </div>

          <div className="field">
            <label htmlFor="reg-password">Пароль</label>
            <div className={`input${errors.password ? " is-invalid" : ""}`}>
              <Lock size={16} className="input__icon" />
              <input
                id="reg-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Минимум 8 символов"
                maxLength={128}
                value={values.password}
                onChange={(event) => updateField("password", event.target.value)}
                onBlur={() => validateField("password")}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "reg-password-error" : "password-strength"
                }
                suppressHydrationWarning
                required
              />
              <button
                type="button"
                className="input__action"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {values.password ? (
              <div
                className="password-strength"
                id="password-strength"
                data-strength={strength}
              >
                <div className="password-strength__bars" aria-hidden="true">
                  {[1, 2, 3, 4].map((level) => (
                    <span key={level} className={level <= strength ? "is-active" : ""} />
                  ))}
                </div>
                <span className="mono">{strengthLabels[strength]}</span>
              </div>
            ) : null}
            {errors.password ? (
              <p className="field__error" id="reg-password-error">
                {errors.password}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="reg-passwordConfirm">Повтори пароль</label>
            <div className={`input${errors.passwordConfirm ? " is-invalid" : ""}`}>
              <Lock size={16} className="input__icon" />
              <input
                id="reg-passwordConfirm"
                name="passwordConfirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Тот же пароль ещё раз"
                maxLength={128}
                value={values.passwordConfirm}
                onChange={(event) =>
                  updateField("passwordConfirm", event.target.value)
                }
                onBlur={() => validateField("passwordConfirm")}
                aria-invalid={Boolean(errors.passwordConfirm)}
                aria-describedby={
                  errors.passwordConfirm ? "reg-passwordConfirm-error" : undefined
                }
                suppressHydrationWarning
                required
              />
            </div>
            {errors.passwordConfirm ? (
              <p className="field__error" id="reg-passwordConfirm-error">
                {errors.passwordConfirm}
              </p>
            ) : null}
          </div>

          <div className="field field--terms">
            <label className="checkbox" htmlFor="reg-terms">
              <input
                id="reg-terms"
                name="terms"
                type="checkbox"
                checked={values.terms}
                onChange={(event) => updateField("terms", event.target.checked)}
                onBlur={() => validateField("terms")}
                aria-invalid={Boolean(errors.terms)}
                aria-describedby={errors.terms ? "reg-terms-error" : undefined}
                suppressHydrationWarning
              />
              <span className="checkbox__box" aria-hidden="true">
                <Check size={11} />
              </span>
              <span className="checkbox__text">
                Я принимаю{" "}
                <a href="/terms" onClick={(event) => event.stopPropagation()}>
                  условия использования
                </a>{" "}
                и{" "}
                <a href="/privacy" onClick={(event) => event.stopPropagation()}>
                  политику конфиденциальности
                </a>
                .
              </span>
            </label>
            {errors.terms ? (
              <p className="field__error" id="reg-terms-error">
                {errors.terms}
              </p>
            ) : null}
          </div>

          {formError ? (
            <div className="form-alert" role="alert">
              <span className="form-alert__icon">!</span>
              <span>{formError}</span>
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn--primary register-submit"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Создаём аккаунт…
              </>
            ) : (
              <>
                Создать аккаунт
                <ArrowUpRight size={18} />
              </>
            )}
          </button>

          <a href="/login" className="btn btn--ghost register-login">
            Войти
            <ArrowRight size={18} />
          </a>

          <p className="register-card__note">
            <Shield size={13} />
            Пароль хранится в виде хеша. Данные передаются по защищённому
            соединению.
          </p>
        </form>
      </div>
    </div>
  );
}
