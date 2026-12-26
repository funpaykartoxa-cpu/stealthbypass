"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { StoreUnavailableError } from "@/lib/errors";
import {
  cancelPracticeBookingAdmin,
  createPracticeSlots,
  deletePracticeSlot,
} from "@/lib/practice";
import {
  isDateString,
  isPracticeTimeInWindow,
  isTimeString,
} from "@/lib/practice-time";

function adminHref(params: Record<string, string>): string {
  const search = new URLSearchParams(params).toString();
  return `/admin/attestation${search ? `?${search}` : ""}`;
}

function parseTimes(raw: string): {
  times: string[];
  outsideWindow: boolean;
} {
  const values = Array.from(
    new Set(
      raw
        .split(/[,\s;]+/)
        .map((value) => value.trim())
        .filter((value) => isTimeString(value)),
    ),
  ).sort();

  return {
    times: values
      .filter((value) => isPracticeTimeInWindow(value))
      .slice(0, 50),
    outsideWindow: values.some((value) => !isPracticeTimeInWindow(value)),
  };
}

export async function createPracticeSlotsAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();

  const date = String(formData.get("date") ?? "").trim();

  if (!isDateString(date)) {
    redirect(adminHref({ error: "date" }));
  }

  const parsedTimes = parseTimes(String(formData.get("times") ?? ""));

  if (parsedTimes.outsideWindow) {
    redirect(adminHref({ error: "window" }));
  }

  if (parsedTimes.times.length === 0) {
    redirect(adminHref({ error: "times" }));
  }

  const rawKind = String(formData.get("kind") ?? "practice");
  const kind = rawKind === "theory" ? "theory" : "practice";
  const rawCapacity = Number.parseInt(
    String(formData.get("capacity") ?? "1"),
    10,
  );
  const capacity = Number.isFinite(rawCapacity)
    ? Math.min(20, Math.max(1, rawCapacity))
    : 1;
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  let result: Awaited<ReturnType<typeof createPracticeSlots>>;

  try {
    result = await createPracticeSlots({
      date,
      times: parsedTimes.times,
      kind,
      capacity,
      note,
    });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      redirect(adminHref({ error: "store" }));
    }

    throw error;
  }

  if (result.created === 0) {
    redirect(
      adminHref({ error: result.skippedPast > 0 ? "past" : "duplicate" }),
    );
  }

  revalidatePath("/attestation");
  revalidatePath("/admin/attestation");
  redirect(adminHref({ created: String(result.created), date }));
}

export async function deletePracticeSlotAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();

  const slotId = String(formData.get("slotId") ?? "").trim().slice(0, 80);

  if (!slotId) {
    redirect(adminHref({ error: "invalid" }));
  }

  let deleted = false;

  try {
    deleted = await deletePracticeSlot(slotId);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      redirect(adminHref({ error: "store" }));
    }

    throw error;
  }

  if (!deleted) {
    redirect(adminHref({ error: "invalid" }));
  }

  revalidatePath("/attestation");
  revalidatePath("/admin/attestation");
  redirect(adminHref({ deleted: "1" }));
}

export async function cancelPracticeBookingAdminAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();

  const bookingId = String(formData.get("bookingId") ?? "")
    .trim()
    .slice(0, 80);

  if (!bookingId) {
    redirect(adminHref({ error: "invalid" }));
  }

  let cancelled = false;

  try {
    cancelled = (await cancelPracticeBookingAdmin(bookingId)) !== null;
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      redirect(adminHref({ error: "store" }));
    }

    throw error;
  }

  if (!cancelled) {
    redirect(adminHref({ error: "invalid" }));
  }

  revalidatePath("/attestation");
  revalidatePath("/admin/attestation");
  redirect(adminHref({ cancelled: "1" }));
}
