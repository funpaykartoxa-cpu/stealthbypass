export type DuplicateField = "username";

export class DuplicateAccountError extends Error {
  readonly field: DuplicateField;

  constructor(field: DuplicateField) {
    super(`An account with this ${field} already exists`);
    this.name = "DuplicateAccountError";
    this.field = field;
  }
}

export class StoreUnavailableError extends Error {
  constructor(message = "Account storage is not configured") {
    super(message);
    this.name = "StoreUnavailableError";
  }
}

export class AccountNotFoundError extends Error {
  constructor(message = "Account not found") {
    super(message);
    this.name = "AccountNotFoundError";
  }
}
