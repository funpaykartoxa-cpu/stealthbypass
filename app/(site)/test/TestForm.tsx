"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  submitTestAction,
  type SubmitTestState,
} from "@/app/(site)/test/actions";
import { Clock } from "@/components/icons";
import { formatRemainingTime } from "@/lib/format";

type TestFormProps = {
  expiresAt: string;
  initialRemainingSeconds: number;
  questions: Array<{ id: string; prompt: string }>;
};

type TimerResponse = {
  status?: string;
  expiresAt?: string | null;
};

async function fetchTestTimer(): Promise<TimerResponse | null> {
  try {
    const response = await fetch("/api/test/timer", { cache: "no-store" });

    if (!response.ok) return null;

    return (await response.json()) as TimerResponse;
  } catch {
    return null;
  }
}

export function TestForm({
  expiresAt,
  initialRemainingSeconds,
  questions,
}: TestFormProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<
    SubmitTestState,
    FormData
  >(submitTestAction, null);
  const [currentExpiresAt, setCurrentExpiresAt] = useState(expiresAt);
  const currentExpiresAtRef = useRef(expiresAt);
  const [remaining, setRemaining] = useState(initialRemainingSeconds);
  const [autoSubmitting, setAutoSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const submittedRef = useRef(false);
  const statusRefreshRef = useRef(false);

  const refreshForStatus = useCallback(() => {
    if (statusRefreshRef.current) return;

    statusRefreshRef.current = true;
    submittedRef.current = true;
    setAutoSubmitting(false);
    router.refresh();
  }, [router]);

  const applyExpiresAt = useCallback((value: string) => {
    currentExpiresAtRef.current = value;
    setCurrentExpiresAt(value);
    setRemaining(
      Math.max(
        0,
        Math.ceil((new Date(value).getTime() - Date.now()) / 1000),
      ),
    );
  }, []);

  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(
        0,
        Math.ceil((new Date(currentExpiresAt).getTime() - Date.now()) / 1000),
      );
      setRemaining(seconds);
    };

    tick();
    const interval = window.setInterval(tick, 1000);

    return () => window.clearInterval(interval);
  }, [currentExpiresAt]);

  // The admin can extend the timer while the test is open. Poll the server so
  // the countdown picks up the new deadline instead of auto-submitting at the
  // original expiry.
  useEffect(() => {
    let active = true;

    const sync = async () => {
      const data = await fetchTestTimer();

      if (!active || !data) return;

      // The admin can unlock the test while this page is still open. In that
      // case the form is no longer valid: refresh the server component so the
      // user sees the unlocked state instead of submitting a stale form.
      if (
        typeof data.status === "string" &&
        data.status !== "in_progress" &&
        data.status !== "unavailable"
      ) {
        refreshForStatus();
        return;
      }

      if (
        data.status !== "in_progress" ||
        typeof data.expiresAt !== "string" ||
        data.expiresAt === currentExpiresAtRef.current
      ) {
        return;
      }

      applyExpiresAt(data.expiresAt);
    };

    void sync();
    const interval = window.setInterval(sync, 15000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void sync();
    };

    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [applyExpiresAt, refreshForStatus]);

  useEffect(() => {
    if (remaining > 0 || submittedRef.current) return;

    let cancelled = false;

    const submitWhenExpired = async () => {
      // Confirm with the server first: the admin may have just added time,
      // unlocked the test, or the test may have already been submitted.
      const data = await fetchTestTimer();

      if (cancelled || submittedRef.current) return;

      if (
        typeof data?.status === "string" &&
        data.status !== "in_progress" &&
        data.status !== "unavailable"
      ) {
        refreshForStatus();
        return;
      }

      if (data?.status === "in_progress" && typeof data.expiresAt === "string") {
        const seconds = Math.max(
          0,
          Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / 1000),
        );

        if (seconds > 0) {
          applyExpiresAt(data.expiresAt);
          return;
        }
      }

      submittedRef.current = true;
      setAutoSubmitting(true);
      formRef.current?.requestSubmit();
    };

    void submitWhenExpired();

    return () => {
      cancelled = true;
    };
  }, [applyExpiresAt, refreshForStatus, remaining]);

  useEffect(() => {
    if (!pending && state?.error) {
      setAutoSubmitting(false);
    }
  }, [pending, state]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const danger = remaining <= 60;

  return (
    <div className="test-run">
      <div className="test-run__bar" data-reveal>
        <div className={`test-timer${danger ? " is-danger" : ""}`}>
          <Clock size={17} />
          <span className="mono test-timer__value">
            {formatRemainingTime(remaining)}
          </span>
          <span className="test-timer__label">осталось</span>
        </div>
        <span className="test-run__meta">
          {questions.length} вопросов, 1 балл за ответ
        </span>
      </div>

      <p className="test-run__warning" data-reveal>
        Таймер продолжает идти, даже если вы покинете страницу. Если
        администратор добавит время, оно появится здесь автоматически. Когда
        время закончится, ответы отправятся автоматически.
      </p>

      {state?.error ? (
        <p className="test-alert" role="alert">
          {state.error}
        </p>
      ) : null}

      <form action={formAction} ref={formRef} className="test-form">
        <div className="test-questions" data-reveal-group>
          {questions.map((question, index) => (
            <article className="test-question" key={question.id} data-reveal>
              <div className="test-question__head">
                <span className="mono test-question__num">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h2 className="test-question__prompt">{question.prompt}</h2>
              </div>
              <label className="test-question__label" htmlFor={`answer-${question.id}`}>
                Ваш ответ
              </label>
              <textarea
                id={`answer-${question.id}`}
                name={`answer_${question.id}`}
                rows={4}
                maxLength={4000}
                placeholder="Напишите ответ по правилам…"
                disabled={pending || autoSubmitting}
              />
            </article>
          ))}
        </div>

        <div className="test-submit" data-reveal>
          <div>
            <span className="test-submit__label">Отправка на проверку</span>
            <p className="test-submit__note">
              После отправки ответы увидит администратор. Баллы появятся в
              результате проверки.
            </p>
          </div>
          <button
            type="submit"
            className="btn btn--primary test-submit__btn"
            disabled={pending || autoSubmitting}
          >
            {pending || autoSubmitting ? "Отправляем…" : "Отправить ответы"}
          </button>
        </div>
      </form>

      {pending || autoSubmitting ? (
        <div className="test-sending" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span>Отправляем ответы…</span>
        </div>
      ) : null}
    </div>
  );
}
