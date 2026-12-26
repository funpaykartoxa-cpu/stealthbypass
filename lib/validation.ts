export type RegistrationField =
  | "username"
  | "password"
  | "passwordConfirm"
  | "terms";

export type RegistrationFieldErrors = Partial<Record<RegistrationField, string>>;

export type RegistrationData = {
  username: string;
  password: string;
};

type ValidationResult =
  | { ok: true; data: RegistrationData }
  | { ok: false; errors: RegistrationFieldErrors };

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateRegistration(input: unknown): ValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: { username: "Некорректные данные формы." } };
  }

  const errors: RegistrationFieldErrors = {};

  const rawUsername = typeof input.username === "string" ? input.username.trim() : "";
  if (!rawUsername) {
    errors.username = "Придумай имя пользователя.";
  } else if (!USERNAME_PATTERN.test(rawUsername)) {
    errors.username = "От 3 до 20 символов: латиница, цифры и _";
  }

  const password = typeof input.password === "string" ? input.password : "";
  if (!password) {
    errors.password = "Придумай пароль.";
  } else if (password.length < 8) {
    errors.password = "Минимум 8 символов.";
  } else if (password.length > 128) {
    errors.password = "Максимум 128 символов.";
  } else if (!/[A-Za-zА-Яа-я]/.test(password) || !/\d/.test(password)) {
    errors.password = "Добавь хотя бы одну букву и одну цифру.";
  }

  const passwordConfirm =
    typeof input.passwordConfirm === "string" ? input.passwordConfirm : "";
  if (!passwordConfirm) {
    errors.passwordConfirm = "Повтори пароль.";
  } else if (password !== passwordConfirm) {
    errors.passwordConfirm = "Пароли не совпадают.";
  }

  if (input.terms !== true) {
    errors.terms = "Нужно принять условия использования.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      username: rawUsername,
      password,
    },
  };
}
