import {
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findAccountForAuth } from "@/lib/accounts";
import { StoreUnavailableError } from "@/lib/errors";
import { verifyPassword } from "@/lib/password";

const ADMIN_COOKIE = "sb_admin_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;

// A syntactically valid scrypt hash used to keep response timing similar when
// the account does not exist. It never matches a real password.
const DUMMY_PASSWORD_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

type AdminConfig = {
  secret: string;
};

export type AdminSession = {
  accountId: string;
  username: string;
};

export type AdminAuthResult =
  | { ok: true; account: { id: string; username: string } }
  | {
      ok: false;
      reason: "unconfigured" | "invalid" | "forbidden" | "blocked" | "unavailable";
    };

function getAllowedAccountIds(): Set<string> {
  const raw = process.env.ADMIN_ACCOUNT_IDS ?? "";

  return new Set(
    raw
      .split(/[\s,;]+/)
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  );
}

/**
 * Returns the bootstrap admin allowlist from ADMIN_ACCOUNT_IDS. Accounts in
 * this list keep admin access even when their stored admin flag is disabled.
 */
export function getAdminAllowlistedIds(): ReadonlySet<string> {
  return getAllowedAccountIds();
}

function getAdminConfig(): AdminConfig | null {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret) return null;

  return { secret };
}

export function isAdminConfigured(): boolean {
  return getAdminConfig() !== null;
}

/**
 * Checks only the bootstrap allowlist. Use hasAdminAccess() when you already
 * have an account loaded and need to include the stored admin flag.
 */
export function isAdminAllowlisted(accountId: string): boolean {
  const normalized = accountId.trim().toUpperCase();
  if (!normalized) return false;

  return getAllowedAccountIds().has(normalized);
}

/**
 * An account has admin access when it is either in the bootstrap allowlist or
 * an existing administrator granted it the stored isAdmin flag.
 */
export function hasAdminAccess(account: {
  id: string;
  isAdmin: boolean;
}): boolean {
  return account.isAdmin || isAdminAllowlisted(account.id);
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeEqual(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("base64url");
}

/**
 * Authenticates a registered account and checks that it has admin access,
 * either through ADMIN_ACCOUNT_IDS or the stored isAdmin flag. Blocked
 * accounts are rejected even when they are administrators.
 */
export async function authenticateAdmin(
  identifier: string,
  password: string,
): Promise<AdminAuthResult> {
  const config = getAdminConfig();
  if (!config) return { ok: false, reason: "unconfigured" };

  let account: Awaited<ReturnType<typeof findAccountForAuth>>;

  try {
    account = await findAccountForAuth(identifier);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      return { ok: false, reason: "unavailable" };
    }

    throw error;
  }

  const passwordMatches = await verifyPassword(
    password,
    account?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!account || !passwordMatches) {
    return { ok: false, reason: "invalid" };
  }

  if (!hasAdminAccess(account)) {
    return { ok: false, reason: "forbidden" };
  }

  if (account.status !== "active") {
    return { ok: false, reason: "blocked" };
  }

  return {
    ok: true,
    account: { id: account.id, username: account.username },
  };
}

export async function createAdminSession(account: {
  id: string;
  username: string;
}): Promise<void> {
  const config = getAdminConfig();
  if (!config) throw new Error("Admin access is not configured");

  const payload = Buffer.from(
    JSON.stringify({
      id: account.id,
      username: account.username,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    }),
    "utf8",
  ).toString("base64url");

  const signature = signPayload(payload, config.secret);
  const cookieStore = await cookies();

  cookieStore.set(ADMIN_COOKIE, `${payload}.${signature}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const config = getAdminConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = signPayload(payload, config.secret);

  if (!safeEqual(signature, expected)) return null;

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }

    const { id, username, exp } = parsed as {
      id?: unknown;
      username?: unknown;
      exp?: unknown;
    };

    if (typeof id !== "string" || typeof username !== "string") return null;
    if (typeof exp !== "number") return null;
    if (exp <= Math.floor(Date.now() / 1000)) return null;

    // Revalidate against the store on every request: a deleted, blocked or
    // demoted account loses admin access immediately.
    const account = await findAccountForAuth(id);
    if (!account || account.status !== "active") return null;
    if (!hasAdminAccess(account)) return null;

    return { accountId: account.id, username: account.username };
  } catch (error) {
    console.error("[admin-auth] session validation failed", error);
    return null;
  }
}

export async function requireAdmin(): Promise<AdminSession> {
  const session = await getAdminSession();

  if (!session) redirect("/admin/login");

  return session;
}

export async function destroyAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
}
