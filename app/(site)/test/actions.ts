"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { StoreUnavailableError } from "@/lib/errors";
import { getQuestionsForTest } from "@/lib/test-questions";
import {
  getTest,
  markCelebrationSeen,
  startTest,
  submitTest,
} from "@/lib/tests";
import { getUserSession, requireUser } from "@/lib/user-auth";

export type SubmitTestState = { error: string } | null;

export async function startTestAction(): Promise<void> {
  const session = await requireUser();
  let unavailable = false;
  let existing: Awaited<ReturnType<typeof getTest>> = null;
  let started = false;

  try {
    existing = await getTest(session.accountId);

    if (!existing || existing.status === "unlocked") {
      const test = await startTest({
        id: session.accountId,
        username: session.username,
      });

      started = test !== null;
    }
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  if (unavailable) {
    redirect("/test?error=unavailable");
  }

  if (existing && existing.status !== "unlocked") {
    redirect("/test");
  }

  if (!started) {
    redirect("/test");
  }

  revalidatePath("/test");
  revalidatePath("/rules");
  revalidatePath("/account");
  revalidatePath("/admin/tests");
  redirect("/test");
}

export async function submitTestAction(
  _previousState: SubmitTestState,
  formData: FormData,
): Promise<SubmitTestState> {
  const session = await requireUser();
  const answers: Record<string, string> = {};

  let unavailable = false;
  let submitted = false;

  try {
    const existing = await getTest(session.accountId);

    if (!existing) {
      revalidatePath("/test");
      redirect("/test");
    }

    // The form can be stale if the admin unlocked the test or another tab
    // already submitted it. Send the user to the current state instead of
    // showing an error for a form that can no longer be submitted.
    if (existing.status !== "in_progress") {
      revalidatePath("/test");
      redirect(existing.status === "pending" ? "/test?submitted=1" : "/test");
    }

    for (const question of getQuestionsForTest(existing)) {
      answers[question.id] = String(
        formData.get(`answer_${question.id}`) ?? "",
      ).slice(0, 4000);
    }

    const test = await submitTest(session.accountId, answers);
    submitted = test !== null;
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  if (unavailable) {
    return {
      error: "Хранилище тестов временно недоступно. Попробуйте позже.",
    };
  }

  if (!submitted) {
    return {
      error: "Не удалось отправить ответы. Обновите страницу и попробуйте снова.",
    };
  }

  revalidatePath("/test");
  revalidatePath("/rules");
  revalidatePath("/account");
  revalidatePath("/admin/tests");
  redirect("/test?submitted=1");
}

/**
 * Marks the one-time pass celebration as seen. This action intentionally does
 * not revalidate the route: the overlay must stay visible after it is marked.
 */
export async function markCelebrationSeenAction(): Promise<void> {
  const session = await getUserSession();
  if (!session) return;

  try {
    await markCelebrationSeen(session.accountId);
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) {
      console.error("[test] failed to mark celebration as seen", error);
    }
  }
}
