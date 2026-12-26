import type { RegistrationFieldErrors } from "@/lib/validation";

export type RegisterSuccess = {
  ok: true;
  account: {
    id: string;
    username: string;
    createdAt: string;
  };
};

export type RegisterError = {
  ok: false;
  message: string;
  code?: "VALIDATION" | "DUPLICATE" | "RATE_LIMIT" | "UNAVAILABLE" | "SERVER";
  errors?: RegistrationFieldErrors;
};

export type RegisterResponse = RegisterSuccess | RegisterError;
