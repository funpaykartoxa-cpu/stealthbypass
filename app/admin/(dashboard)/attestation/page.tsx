import type { Metadata } from "next";
import {
  cancelPracticeBookingAdminAction,
  createPracticeSlotsAction,
  deletePracticeSlotAction,
} from "@/app/admin/attestation-actions";
import { AdminPageHead } from "@/components/admin/AdminPageHead";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { StoreUnavailableNotice } from "@/components/admin/StoreUnavailableNotice";
import { Calendar, Clock, Plus, Trash } from "@/components/icons";
import { StoreUnavailableError } from "@/lib/errors";
import {
  listAdminPracticeSlots,
  type PracticeSlot,
} from "@/lib/practice";
import {
  formatPracticeDateFull,
  getMoscowDate,
  pluralBookings,
  pluralSlots,
} from "@/lib/practice-time";

export const metadata: Metadata = {
  title: "Аттестация",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  created?: string | string[];
  deleted?: string | string[];
  cancelled?: string | string[];
  error?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function getAlert(
  params: SearchParams,
): { tone: "success" | "danger"; message: string } | null {
  const created = Number.parseInt(first(params.created), 10);

  if (Number.isFinite(created) && created > 0) {
    return {
      tone: "success",
      message: `Добавлено слотов: ${created}. Расписание обновлено на сайте.`,
    };
  }

  if (first(params.deleted) === "1") {
    return {
      tone: "success",
      message: "Слот удалён вместе со всеми записями.",
    };
  }

  if (first(params.cancelled) === "1") {
    return {
      tone: "success",
      message: "Запись пользователя отменена, место снова свободно.",
    };
  }

  const error = first(params.error);

  if (!error) return null;

  const messages: Record<string, string> = {
    date: "Укажите корректную дату слота.",
    times:
      "Укажите время в формате ЧЧ:ММ. Можно добавить несколько слотов через запятую.",
    window:
      "Время слота должно быть в диапазоне 16:00–23:00 по Москве. Стандартные слоты создаются автоматически.",
    past: "Все указанные слоты уже прошли. Выберите будущее время.",
    duplicate: "Такие слоты уже есть в расписании.",
    store: "Хранилище расписания временно недоступно. Попробуйте позже.",
    invalid: "Не удалось выполнить действие. Обновите страницу и попробуйте снова.",
  };

  return {
    tone: "danger",
    message:
      messages[error] ?? "Не удалось выполнить действие. Попробуйте ещё раз.",
  };
}

function AdminSlotRow({ slot }: { slot: PracticeSlot }) {
  return (
    <article
      className={`admin-practice-slot${
        slot.status === "expired" ? " is-expired" : ""
      }`}
    >
      <span className="mono admin-practice-slot__time">{slot.time}</span>

      <div className="admin-practice-slot__info">
        <div className="admin-practice-slot__title">
          <span className={`practice-kind practice-kind--${slot.kind}`}>
            {slot.kind === "theory" ? "Теория" : "Практика"}
          </span>
          <span>
            {slot.bookedCount} / {slot.capacity} занято
          </span>
          {slot.status === "expired" ? (
            <span className="admin-practice-slot__state">Истекло</span>
          ) : null}
        </div>

        {slot.note ? (
          <p className="admin-practice-slot__note">{slot.note}</p>
        ) : null}

        {slot.bookings.length > 0 ? (
          <div className="admin-practice-bookings">
            {slot.bookings.map((booking) => (
              <span key={booking.id} className="admin-practice-booking">
                @{booking.username}
                <form action={cancelPracticeBookingAdminAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <button
                    type="submit"
                    title={`Отменить запись @${booking.username}`}
                    aria-label={`Отменить запись @${booking.username}`}
                  >
                    ×
                  </button>
                </form>
              </span>
            ))}
          </div>
        ) : (
          <p className="admin-practice-slot__note">Пока никто не записан.</p>
        )}
      </div>

      <div className="admin-practice-slot__actions">
        <form action={deletePracticeSlotAction}>
          <input type="hidden" name="slotId" value={slot.id} />
          <ConfirmSubmit
            className="admin-btn admin-btn--danger"
            message={`Удалить слот ${slot.date} в ${slot.time}? Все записи будут удалены.`}
          >
            <Trash size={13} />
            Удалить
          </ConfirmSubmit>
        </form>
      </div>
    </article>
  );
}

export default async function AdminAttestationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const alert = getAlert(params);
  const today = getMoscowDate();

  let slots: PracticeSlot[] = [];
  let storeUnavailable = false;

  try {
    slots = await listAdminPracticeSlots(today, 29);
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      storeUnavailable = true;
    } else {
      throw error;
    }
  }

  if (storeUnavailable) {
    return (
      <>
        <AdminPageHead
          title="Аттестация"
          description="Расписание практики и теории, записи пользователей и управление слотами."
        />
        <StoreUnavailableNotice />
      </>
    );
  }

  const groups = new Map<string, PracticeSlot[]>();

  for (const slot of slots) {
    const list = groups.get(slot.date);

    if (list) list.push(slot);
    else groups.set(slot.date, [slot]);
  }

  const sortedGroups = Array.from(groups.entries()).sort(([left], [right]) =>
    left.localeCompare(right),
  );
  const upcomingSlots = slots.filter((slot) => slot.status !== "expired");
  const upcomingBookings = upcomingSlots.reduce(
    (total, slot) => total + slot.bookedCount,
    0,
  );
  const freeSeats = upcomingSlots.reduce(
    (total, slot) => total + Math.max(0, slot.capacity - slot.bookedCount),
    0,
  );

  return (
    <>
      <AdminPageHead
        title="Аттестация"
        description="Расписание на ближайшие 30 дней. Стандартные слоты создаются автоматически каждый день с 16:00 до 23:00; администратор может добавлять свои слоты и отменять записи."
        actions={
          <span className="admin-count mono">
            <Calendar size={15} />
            {upcomingSlots.length} слотов
          </span>
        }
      />

      {alert ? (
        <p
          className={`admin-alert admin-alert--${alert.tone}`}
          role={alert.tone === "danger" ? "alert" : "status"}
        >
          {alert.message}
        </p>
      ) : null}

      <div className="admin-practice-layout">
        <section className="admin-panel">
          <div className="admin-panel__head">
            <div>
              <h2 className="admin-panel__title">Добавить свои слоты</h2>
            </div>
            <Clock size={16} className="admin-practice-clock" />
          </div>

          <form action={createPracticeSlotsAction} className="admin-practice-form">
            <label className="admin-field">
              <span className="admin-field__label">Дата</span>
              <input
                className="admin-practice-input"
                type="date"
                name="date"
                defaultValue={today}
                min={today}
                required
              />
            </label>

            <label className="admin-field">
              <span className="admin-field__label">Время (МСК, 16:00–23:00)</span>
              <input
                className="admin-practice-input"
                type="text"
                name="times"
                placeholder="16:00, 16:30, 17:00"
                required
              />
            </label>

            <label className="admin-field">
              <span className="admin-field__label">Тип</span>
              <select
                className="admin-practice-input"
                name="kind"
                defaultValue="practice"
              >
                <option value="practice">Практика</option>
                <option value="theory">Теория</option>
              </select>
            </label>

            <label className="admin-field">
              <span className="admin-field__label">Мест в слоте</span>
              <input
                className="admin-practice-input"
                type="number"
                name="capacity"
                min={1}
                max={20}
                defaultValue={1}
              />
            </label>

            <label className="admin-field admin-practice-form__wide">
              <span className="admin-field__label">Комментарий</span>
              <input
                className="admin-practice-input"
                type="text"
                name="note"
                maxLength={200}
                placeholder="Например: практика с наставником"
              />
            </label>

            <div className="admin-practice-form__actions">
              <button type="submit" className="admin-btn admin-btn--primary">
                <Plus size={15} />
                Добавить слоты
              </button>
            </div>
          </form>

          <p className="admin-practice-hint">
            Стандартное расписание создаётся автоматически каждый день с 16:00
            до 23:00 с шагом 30 минут. Здесь можно добавить дополнительные слоты:
            укажите время через запятую. Прошедшее время и дубликаты будут
            пропущены. Время указано по Москве (МСК, UTC+3).
          </p>
        </section>

        <aside className="admin-panel">
          <div className="admin-panel__head">
            <div>
              <h2 className="admin-panel__title">Сводка</h2>
            </div>
          </div>

          <dl className="admin-practice-stats">
            <div>
              <dt>Слотов впереди</dt>
              <dd>{upcomingSlots.length}</dd>
            </div>
            <div>
              <dt>Активных записей</dt>
              <dd>{upcomingBookings}</dd>
            </div>
            <div>
              <dt>Свободных мест</dt>
              <dd>{freeSeats}</dd>
            </div>
          </dl>

          <p className="admin-practice-hint">
            Запись закрывается автоматически в момент начала слота. Пользователь
            может отменить запись до начала, после этого место освобождается.
          </p>
        </aside>
      </div>

      <div className="admin-practice-days">
        {sortedGroups.length === 0 ? (
          <div className="admin-practice-empty">
            Слотов пока нет. Добавьте первый слот в форме выше.
          </div>
        ) : (
          sortedGroups.map(([date, dateSlots]) => {
            const dateBookings = dateSlots.reduce(
              (total, slot) => total + slot.bookedCount,
              0,
            );

            return (
              <section className="admin-practice-day" key={date}>
                <header className="admin-practice-day__head">
                  <div>
                    <h2 className="admin-practice-day__title">
                      {formatPracticeDateFull(date)}
                    </h2>
                    <span className="admin-practice-day__meta">
                      {dateSlots.length} {pluralSlots(dateSlots.length)},{" "}
                      {dateBookings} {pluralBookings(dateBookings)}
                    </span>
                  </div>
                  <span className="mono admin-practice-day__meta">{date}</span>
                </header>

                <div className="admin-practice-slots">
                  {dateSlots.map((slot) => (
                    <AdminSlotRow key={slot.id} slot={slot} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </>
  );
}
