"use client";

import { useEffect, useRef, useState } from "react";
import { markCelebrationSeenAction } from "@/app/(site)/test/actions";
import { Trophy } from "@/components/icons";

export function PassedCelebration() {
  const [visible, setVisible] = useState(true);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    void markCelebrationSeenAction();
  }, []);

  useEffect(() => {
    if (!visible) return;

    document.body.classList.add("celebration-open");
    buttonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    const timeout = window.setTimeout(() => setVisible(false), 14_000);

    return () => {
      document.body.classList.remove("celebration-open");
      window.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(timeout);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="celebration"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
    >
      <div className="celebration__content">
        <span className="celebration__mark">
          <Trophy size={38} />
        </span>
        <h2 className="celebration__title" id="celebration-title">
          Тест сдан
        </h2>
        <p className="celebration__text">
          Тест по правилам успешно пройден. Результат уже в профиле, а доступ к
          странице правил может открыть администратор.
        </p>
        <button
          ref={buttonRef}
          type="button"
          className="btn btn--primary celebration__btn"
          onClick={() => setVisible(false)}
        >
          Продолжить
        </button>
      </div>
    </div>
  );
}
