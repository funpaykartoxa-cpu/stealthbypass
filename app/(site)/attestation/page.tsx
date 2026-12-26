import type { Metadata } from "next";
import Link from "next/link";
import {
  bookPracticeSlotAction,
  cancelPracticeBookingAction,
} from "@/app/(site)/attestation/actions";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Plus,
} from "@/components/icons";
import { StoreUnavailableError } from "@/lib/errors";
import {
  getMyUpcomingPracticeBooking,
  getPracticeSlots,
  type MyPracticeBooking,
  type PracticeSlot,
} from "@/lib/practice";
import {
  addDays,
  formatPracticeDateFull,
  formatPracticeDayNumber,
  formatPracticeRange,
  formatPracticeWeekday,
  getMoscowDate,
  isDateInWeek,
  isDateString,
  pluralSlots,
  startOfWeek,
} from "@/lib/practice-time";
import { getUserSession } from "@/lib/user-auth";

export const metadata: Metadata = {
  title: "Запись на аттестацию",
  description:
    "Запись на практику и аттестацию StealthBypass: выберите удобный день и время.",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  date?: string | string[];
  week?: string | string[];
  booked?: string | string[];
  cancelled?: string | string[];
  error?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function getAlert(
  params: SearchParams,
): { tone: "success" | "danger"; message: string } | null {
  if (first(params.booked) === "1") {
    return {
      tone: "success",
      message:
        "Вы записаны на аттестацию. Если планы изменятся, отмените запись заранее.",
    };
  }

  if (first(params.cancelled) === "1") {
    return {
      tone: "success",
      message: "Запись отменена. Вы можете выбрать другое время.",
    };
  }

  const error = first(params.error);

  if (!error) return null;

  const messages: Record<string, string> = {
    invalid: "Не удалось выполнить действие. Обновите страницу и попробуйте снова.",
    unavailable:
      "Хранилище расписания временно недоступно. Попробуйте позже.",
    "not-found": "Слот не найден. Возможно, его уже удалили.",
    expired: "Время этого слота уже прошло. Выберите другой день.",
    full: "Все места в этом слоте уже заняты. Выберите другое время.",
    "already-booked":
      "У вас уже есть активная запись. Сначала отмените её, чтобы выбрать новое время.",
    cancel:
      "Не удалось отменить запись. Возможно, слот уже начался или запись была отменена.",
  };

  return {
    tone: "danger",
    message:
      messages[error] ?? "Не удалось выполнить действие. Попробуйте ещё раз.",
  };
}

function freeSlots(slots: PracticeSlot[]): number {
  return slots.filter((slot) => slot.status === "available").length;
}

function kindLabel(kind: PracticeSlot["kind"]): string {
  return kind === "theory" ? "Теория" : "Практика";
}

function SlotCard({
  slot,
  activeDate,
  isAuthed,
}: {
  slot: PracticeSlot;
  activeDate: string;
  isAuthed: boolean;
}) {
  const names = slot.bookings.map((booking) => `@${booking.username}`).join(", ");
  const subtitle =
    slot.note ??
    (slot.capacity > 1
      ? `${slot.bookedCount} из ${slot.capacity} мест`
      : slot.isMine
        ? "Ваша запись"
        : slot.bookings.length > 0
          ? "Слот занят"
          : "Свободно для записи");

  return (
    <article
      className={`practice-slot is-${slot.status}${
        slot.isMine ? " is-mine" : ""
      }`}
      data-reveal
    >
      <span className="mono practice-slot__time">{slot.time}</span>

      <div className="practice-slot__person">
        <span
          className={`practice-slot__avatar${
            slot.bookings.length > 0 ? "" : " is-empty"
          }`}
        >
          {slot.bookings.length > 0 ? (
            slot.bookings[0].username.slice(0, 1).toUpperCase()
          ) : (
            <Plus size={13} />
          )}
        </span>
        <div className="practice-slot__person-text">
          <strong>{names || "Свободно"}</strong>
          <span>{subtitle}</span>
        </div>
      </div>

      <span className={`practice-kind practice-kind--${slot.kind}`}>
        {kindLabel(slot.kind)}
      </span>

      <div className="practice-slot__action">
        {slot.isMine && slot.status !== "expired" ? (
          <form action={cancelPracticeBookingAction}>
            <input type="hidden" name="bookingId" value={slot.myBookingId ?? ""} />
            <input type="hidden" name="date" value={activeDate} />
            <button
              type="submit"
              className="practice-action practice-action--muted"
            >
              Отменить
            </button>
          </form>
        ) : slot.status === "expired" ? (
          <span className="practice-status practice-status--expired">
            Истекло
          </span>
        ) : slot.status === "full" ? (
          <span className="practice-status practice-status--full">Занято</span>
        ) : isAuthed ? (
          <form action={bookPracticeSlotAction}>
            <input type="hidden" name="slotId" value={slot.id} />
            <input type="hidden" name="date" value={activeDate} />
            <button type="submit" className="practice-action">
              Записаться
            </button>
          </form>
        ) : (
          <Link
            href="/login?error=account-required"
            className="practice-action practice-action--muted"
          >
            Войти
          </Link>
        )}
      </div>
    </article>
  );
}

function HowItWorks() {
  return (
    <div className="practice-side__card" data-reveal>
      <span className="practice-side__label">Как это работает</span>
      <ol className="practice-side__steps">
        <li>
          <span className="mono">01</span>
          <p>Выберите день в календаре и свободное время.</p>
        </li>
        <li>
          <span className="mono">02</span>
          <p>Запишитесь на практику. Одна активная запись на аккаунт.</p>
        </li>
        <li>
          <span className="mono">03</span>
          <p>Приходите к указанному времени. Отменить запись можно до начала.</p>
        </li>
      </ol>
    </div>
  );
}

function PracticeAside({
  myBooking,
  isAuthed,
  activeDate,
}: {
  myBooking: MyPracticeBooking | null;
  isAuthed: boolean;
  activeDate: string;
}) {
  if (!isAuthed) {
    return (
      <aside className="practice-side">
        <div className="practice-side__card practice-side__guest" data-reveal>
          <span className="practice-side__label">Доступ</span>
          <h3>Войдите, чтобы записаться</h3>
          <p>
            Запись на аттестацию доступна только участникам с аккаунтом
            StealthBypass.
          </p>
          <Link
            href="/login?error=account-required"
            className="btn btn--primary btn--sm"
          >
            Войти
            <ArrowRight size={16} />
          </Link>
        </div>
        <HowItWorks />
        <div className="practice-side__note" data-reveal>
          <Lock size={18} />
          <div>
            <h3>Одна активная запись</h3>
            <p>
              Нельзя записаться на несколько слотов одновременно. Отмена
              освобождает место для другого участника.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  if (myBooking) {
    return (
      <aside className="practice-side">
        <div
          className="practice-side__card practice-side__card--booking"
          data-reveal
        >
          <span className="practice-side__label">Ваша запись</span>
          <div className="practice-booking">
            <span className="practice-booking__date">
              {formatPracticeDateFull(myBooking.date)}
            </span>
            <strong className="practice-booking__time">{myBooking.time}</strong>
            <span className={`practice-kind practice-kind--${myBooking.kind}`}>
              {kindLabel(myBooking.kind)}
            </span>
            {myBooking.note ? <p>{myBooking.note}</p> : null}
          </div>
          <form action={cancelPracticeBookingAction}>
            <input
              type="hidden"
              name="bookingId"
              value={myBooking.bookingId}
            />
            <input type="hidden" name="date" value={activeDate} />
            <button type="submit" className="btn btn--ghost btn--sm">
              Отменить запись
            </button>
          </form>
        </div>
        <HowItWorks />
      </aside>
    );
  }

  return (
    <aside className="practice-side">
      <HowItWorks />
      <div className="practice-side__note" data-reveal>
        <Lock size={18} />
        <div>
          <h3>Одна активная запись</h3>
          <p>
            Нельзя записаться на несколько слотов одновременно. Отмена
            освобождает место для другого участника.
          </p>
        </div>
      </div>
      <div className="practice-side__note" data-reveal>
        <Clock size={18} />
        <div>
          <h3>Время по Москве</h3>
          <p>
            Все слоты указаны по московскому времени (МСК, UTC+3). Приходите
            немного заранее.
          </p>
        </div>
      </div>
    </aside>
  );
}

export default async function AttestationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await getUserSession();
  const params = await searchParams;
  const today = getMoscowDate();
  const rawDate = first(params.date);
  const requestedDate = isDateString(rawDate) ? rawDate : today;
  const rawWeek = first(params.week);
  let weekStart =
    rawWeek && isDateString(rawWeek)
      ? startOfWeek(rawWeek)
      : startOfWeek(requestedDate);

  if (!isDateInWeek(requestedDate, weekStart)) {
    weekStart = startOfWeek(requestedDate);
  }

  const weekEnd = addDays(weekStart, 6);
  const weekDates = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index),
  );
  const activeDate = requestedDate;
  const alert = getAlert(params);

  let weekSlots: PracticeSlot[] = [];
  let myBooking: MyPracticeBooking | null = null;
  let unavailable = false;

  try {
    weekSlots = await getPracticeSlots(weekStart, weekEnd, session?.accountId);

    if (session) {
      myBooking = await getMyUpcomingPracticeBooking(session.accountId);
    }
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  const slotsByDate = new Map<string, PracticeSlot[]>();

  for (const slot of weekSlots) {
    const list = slotsByDate.get(slot.date);

    if (list) list.push(slot);
    else slotsByDate.set(slot.date, [slot]);
  }

  const daySlots = slotsByDate.get(activeDate) ?? [];
  const dayGroups = new Map<string, PracticeSlot[]>();

  for (const slot of daySlots) {
    const list = dayGroups.get(slot.time);

    if (list) list.push(slot);
    else dayGroups.set(slot.time, [slot]);
  }

  const groups = Array.from(dayGroups.entries()).sort(([left], [right]) =>
    left.localeCompare(right),
  );
  const dayFree = freeSlots(daySlots);
  const prevWeek = addDays(weekStart, -7);
  const nextWeek = addDays(weekStart, 7);

  return (
    <section className="practice" aria-labelledby="practice-title">
      <div className="container practice__container">
        <header className="practice__head">
          <h1 className="practice__title" id="practice-title">
            Запись на аттестацию
          </h1>
          <p className="practice__lead">
            Выберите день и время практики. Слоты доступны каждый день с 16:00
            до 23:00 по московскому времени. Запись открыта участникам с
            аккаунтом.
          </p>
          <div className="practice__meta">
            <span className="status-pill">Запись открыта</span>
            <span className="mono practice__timezone">МСК, UTC+3</span>
          </div>
        </header>

        {alert ? (
          <p
            className={`practice-alert practice-alert--${alert.tone}`}
            role={alert.tone === "danger" ? "alert" : "status"}
            data-reveal
          >
            {alert.message}
          </p>
        ) : null}

        {unavailable ? (
          <div
            className="practice-empty practice-empty--unavailable"
            data-reveal
          >
            <AlertTriangle size={26} />
            <h3>Расписание временно недоступно</h3>
            <p>
              Не удалось подключиться к хранилищу расписания. Попробуйте
              обновить страницу позже.
            </p>
            <Link href="/attestation" className="btn btn--ghost btn--sm">
              Обновить
            </Link>
          </div>
        ) : (
          <div className="practice-layout">
            <div className="practice-main">
              <div className="practice-calendar">
                <div className="practice-calendar__head" data-reveal>
                  <div>
                    <span className="practice-calendar__label">Неделя</span>
                    <strong className="practice-calendar__range">
                      {formatPracticeRange(weekStart)}
                    </strong>
                  </div>
                  <div className="practice-calendar__nav">
                    <Link
                      href={`/attestation?week=${prevWeek}&date=${prevWeek}`}
                      aria-label="Предыдущая неделя"
                    >
                      <ChevronLeft size={16} />
                    </Link>
                    <Link
                      href={`/attestation?week=${nextWeek}&date=${nextWeek}`}
                      aria-label="Следующая неделя"
                    >
                      <ChevronRight size={16} />
                    </Link>
                  </div>
                </div>

                <div className="practice-days" data-reveal-group>
                  {weekDates.map((day) => {
                    const slots = slotsByDate.get(day) ?? [];
                    const free = freeSlots(slots);
                    const expired =
                      slots.length > 0 &&
                      slots.every((slot) => slot.status === "expired");

                    return (
                      <Link
                        key={day}
                        href={`/attestation?week=${weekStart}&date=${day}`}
                        className={`practice-day${
                          day === activeDate ? " is-active" : ""
                        }${day === today ? " is-today" : ""}`}
                        aria-current={day === activeDate ? "date" : undefined}
                        data-reveal
                      >
                        <span className="practice-day__weekday">
                          {formatPracticeWeekday(day)}
                        </span>
                        <strong>{formatPracticeDayNumber(day)}</strong>
                        <span className="practice-day__count">
                          {slots.length === 0
                            ? "Нет слотов"
                            : expired
                              ? "Истекло"
                              : free > 0
                                ? `${free} ${pluralSlots(free)}`
                                : "Мест нет"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="practice-list">
                <div className="practice-list__head" data-reveal>
                  <h2 className="practice-list__title">
                    {formatPracticeDateFull(activeDate)}
                  </h2>
                  <span className="practice-list__meta">
                    Свободно {dayFree} из {daySlots.length}
                  </span>
                </div>

                {groups.length === 0 ? (
                  <div className="practice-empty" data-reveal>
                    <Calendar size={26} />
                    <h3>На этот день слотов пока нет</h3>
                    <p>
                      Выберите другой день или загляните позже — расписание
                      обновляет администратор.
                    </p>
                  </div>
                ) : (
                  groups.map(([time, slots]) => (
                    <section className="practice-group" key={time}>
                      {slots.length > 1 ? (
                        <header className="practice-group__head">
                          <span className="mono practice-group__time">{time}</span>
                          <span className="mono practice-group__count">
                            {slots.length} {pluralSlots(slots.length)}
                          </span>
                        </header>
                      ) : null}
                      <div className="practice-slots" data-reveal-group>
                        {slots.map((slot) => (
                          <SlotCard
                            key={slot.id}
                            slot={slot}
                            activeDate={activeDate}
                            isAuthed={session !== null}
                          />
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </div>

            <PracticeAside
              myBooking={myBooking}
              isAuthed={session !== null}
              activeDate={activeDate}
            />
          </div>
        )}
      </div>
    </section>
  );
}
