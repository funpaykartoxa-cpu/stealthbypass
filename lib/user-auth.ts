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

const USER_COOKIE = "sb_user_session";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

// A syntactically valid scrypt hash used to keep response timing similar when
// the account does not exist. It never matches a real password.
const DUMMY_PASSWORD_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

export type UserSession = {
  accountId: string;
  username: string;
};

export type UserAuthResult =
  | { ok: true; account: { id: string; username: string } }
  | {
      ok: false;
      reason: "unconfigured" | "invalid" | "blocked" | "unavailable";
    };

function getSessionSecret(): string | null {
  return process.env.USER_SESSION_SECRET ?? process.env.ADMIN_SESSION_SECRET ?? null;
}

export function isUserAuthConfigured(): boolean {
  return getSessionSecret() !== null;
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
 * Authenticates any registered, active account. Admin rights are checked
 * separately when the user opens the admin panel from their profile.
 */
export async function authenticateUser(
  identifier: string,
  password: string,
): Promise<UserAuthResult> {
  if (!isUserAuthConfigured()) return { ok: false, reason: "unconfigured" };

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

  if (account.status !== "active") {
    return { ok: false, reason: "blocked" };
  }

  return {
    ok: true,
    account: { id: account.id, username: account.username },
  };
}

export async function createUserSession(account: {
  id: string;
  username: string;
}): Promise<void> {
  const secret = getSessionSecret();
  if (!secret) throw new Error("User auth is not configured");

  const payload = Buffer.from(
    JSON.stringify({
      id: account.id,
      username: account.username,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    }),
    "utf8",
  ).toString("base64url");

  const signature = signPayload(payload, secret);
  const cookieStore = await cookies();

  cookieStore.set(USER_COOKIE, `${payload}.${signature}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getUserSession(): Promise<UserSession | null> {
  const secret = getSessionSecret();
  if (!secret) return null;

  const cookieStore = await cookies();
  const token = cookieStore.get(USER_COOKIE)?.value;
  if (!token) return null;

  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = signPayload(payload, secret);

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

    // Revalidate against the store so deleted or blocked accounts lose access.
    const account = await findAccountForAuth(id);
    if (!account || account.status !== "active") return null;

    return { accountId: account.id, username: account.username };
  } catch (error) {
    console.error("[user-auth] session validation failed", error);
    return null;
  }
}

export async function requireUser(): Promise<UserSession> {
  const session = await getUserSession();

  if (!session) redirect("/login");

  return session;
}

export async function destroyUserSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(USER_COOKIE);
}
