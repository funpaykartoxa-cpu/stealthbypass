"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { StoreUnavailableError } from "@/lib/errors";
import { TEST_QUESTION_BANK } from "@/lib/test-questions";
import { addTestTime, gradeTest, unlockTest } from "@/lib/tests";
import type { TestResult, TestScore } from "@/lib/test-types";

function getAccountId(formData: FormData): string {
  return String(formData.get("accountId") ?? "").trim().slice(0, 80);
}

function testHref(accountId: string, params: Record<string, string>): string {
  const search = new URLSearchParams(params).toString();
  return `/admin/tests/${encodeURIComponent(accountId)}${search ? `?${search}` : ""}`;
}

export async function gradeTestAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const accountId = getAccountId(formData);
  const rawResult = String(formData.get("result") ?? "");

  if (!accountId) redirect("/admin/tests?error=invalid");

  if (rawResult !== "passed" && rawResult !== "failed") {
    redirect(testHref(accountId, { error: "result" }));
  }

  const scores: Record<string, TestScore> = {};

  for (const question of TEST_QUESTION_BANK) {
    const raw = String(formData.get(`score_${question.id}`) ?? "0");
    scores[question.id] = raw === "0.5" ? 0.5 : raw === "1" ? 1 : 0;
  }

  const result: TestResult = rawResult;
  let unavailable = false;
  let updated = false;

  try {
    const test = await gradeTest(accountId, scores, result);
    updated = test !== null;
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  if (unavailable) {
    redirect(testHref(accountId, { error: "store" }));
  }

  if (!updated) {
    redirect(testHref(accountId, { error: "state" }));
  }

  revalidatePath("/admin/tests");
  revalidatePath(`/admin/tests/${accountId}`);
  revalidatePath("/test");
  revalidatePath("/rules");
  revalidatePath("/account");
  redirect(testHref(accountId, { saved: "1" }));
}

export async function addTestTimeAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const accountId = getAccountId(formData);
  const rawMinutes = Number.parseInt(String(formData.get("minutes") ?? "5"), 10);
  const minutes = Number.isFinite(rawMinutes) ? rawMinutes : 5;

  if (!accountId) redirect("/admin/tests?error=invalid");

  let unavailable = false;
  let updated = false;

  try {
    const test = await addTestTime(accountId, minutes);
    updated = test !== null;
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  if (unavailable) {
    redirect(testHref(accountId, { error: "store" }));
  }

  if (!updated) {
    redirect(testHref(accountId, { error: "time" }));
  }

  revalidatePath("/admin/tests");
  revalidatePath(`/admin/tests/${accountId}`);
  revalidatePath("/test");
  redirect(testHref(accountId, { time: "1" }));
}

export async function unlockTestAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const accountId = getAccountId(formData);

  if (!accountId) redirect("/admin/tests?error=invalid");

  let unavailable = false;
  let updated = false;

  try {
    const test = await unlockTest(accountId);
    updated = test !== null;
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  if (unavailable) {
    redirect(testHref(accountId, { error: "store" }));
  }

  if (!updated) {
    redirect(testHref(accountId, { error: "state" }));
  }

  revalidatePath("/admin/tests");
  revalidatePath(`/admin/tests/${accountId}`);
  revalidatePath("/test");
  revalidatePath("/rules");
  revalidatePath("/account");
  redirect(testHref(accountId, { unlocked: "1" }));
}
