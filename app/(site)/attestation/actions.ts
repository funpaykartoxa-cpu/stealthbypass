"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { StoreUnavailableError } from "@/lib/errors";
import {
  bookPracticeSlot,
  cancelPracticeBooking,
} from "@/lib/practice";
import { getMoscowDate, isDateString } from "@/lib/practice-time";
import { requireUser } from "@/lib/user-auth";

function getDate(formData: FormData): string {
  const value = String(formData.get("date") ?? "");
  return isDateString(value) ? value : getMoscowDate();
}

function practiceHref(date: string, params: Record<string, string>): string {
  const search = new URLSearchParams({ date, ...params }).toString();
  return `/attestation?${search}`;
}

export async function bookPracticeSlotAction(formData: FormData): Promise<void> {
  const session = await requireUser();
  const date = getDate(formData);
  const slotId = String(formData.get("slotId") ?? "").trim().slice(0, 80);

  if (!slotId) {
    redirect(practiceHref(date, { error: "invalid" }));
  }

  let result: Awaited<ReturnType<typeof bookPracticeSlot>>;

  try {
    result = await bookPracticeSlot(slotId, {
      id: session.accountId,
      username: session.username,
    });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      redirect(practiceHref(date, { error: "unavailable" }));
    }

    throw error;
  }

  if (!result.ok) {
    redirect(practiceHref(result.date ?? date, { error: result.reason }));
  }

  revalidatePath("/attestation");
  revalidatePath("/admin/attestation");
  redirect(practiceHref(result.date, { booked: "1" }));
}

export async function cancelPracticeBookingAction(
  formData: FormData,
): Promise<void> {
  const session = await requireUser();
  const date = getDate(formData);
  const bookingId = String(formData.get("bookingId") ?? "").trim().slice(0, 80);

  if (!bookingId) {
    redirect(practiceHref(date, { error: "invalid" }));
  }

  let cancelledDate: string | null = null;

  try {
    cancelledDate = await cancelPracticeBooking(bookingId, session.accountId);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      redirect(practiceHref(date, { error: "unavailable" }));
    }

    throw error;
  }

  if (!cancelledDate) {
    redirect(practiceHref(date, { error: "cancel" }));
  }

  revalidatePath("/attestation");
  revalidatePath("/admin/attestation");
  redirect(practiceHref(cancelledDate, { cancelled: "1" }));
}
