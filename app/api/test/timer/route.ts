import { NextResponse } from "next/server";
import { StoreUnavailableError } from "@/lib/errors";
import { getTest } from "@/lib/tests";
import { getUserSession } from "@/lib/user-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(data: unknown, init?: ResponseInit) {
  const response = NextResponse.json(data, init);
  response.headers.set("Cache-Control", "no-store");

  return response;
}

export async function GET() {
  const session = await getUserSession();

  if (!session) {
    return json({ status: "unauthorized", expiresAt: null }, { status: 401 });
  }

  try {
    const test = await getTest(session.accountId);

    return json({
      status: test?.status ?? "not_started",
      expiresAt: test?.expiresAt ?? null,
    });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      return json({ status: "unavailable", expiresAt: null }, { status: 503 });
    }

    throw error;
  }
}
