"use client";

import { useState } from "react";
import { gradeTestAction } from "@/app/admin/test-actions";
import { formatScore } from "@/lib/format";
import type { TestRecord, TestScore } from "@/lib/test-types";

type GradingQuestion = {
  id: string;
  prompt: string;
  expected: string;
};

const SCORE_OPTIONS: TestScore[] = [0, 0.5, 1];

function normalizeScore(value: unknown): TestScore {
  return value === 0.5 || value === 1 ? value : 0;
}

export function TestGradingForm({
  test,
  questions,
  readOnly = false,
}: {
  test: TestRecord;
  questions: GradingQuestion[];
  readOnly?: boolean;
}) {
  const [scores, setScores] = useState<Record<string, TestScore>>(() =>
    Object.fromEntries(
      questions.map((question) => [
        question.id,
        normalizeScore(test.scores[question.id]),
      ]),
    ),
  );

  const total = questions.reduce(
    (sum, question) => sum + (scores[question.id] ?? 0),
    0,
  );

  const content = (
    <>
      <div className="admin-grading__head">
        <div>
          <h2 className="admin-panel__title">Ответы и баллы</h2>
        </div>
        <span className="admin-grading__hint">
          {readOnly ? "Только просмотр" : "0 / 0.5 / 1 за каждый ответ"}
        </span>
      </div>

      <div className="admin-grading__list">
        {questions.map((question, index) => (
          <fieldset className="admin-grade-question" key={question.id}>
            <legend className="admin-grade-question__legend">
              <span className="mono">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{question.prompt}</span>
            </legend>

            <div className="admin-grade-answer">
              <span className="admin-grade-answer__label">
                Ответ пользователя
              </span>
              <p>{test.answers[question.id]?.trim() || "Ответ не дан."}</p>
            </div>

            <div className="admin-grade-expected">
              <span className="admin-grade-expected__label">
                Эталонный ответ
              </span>
              <p>{question.expected}</p>
            </div>

            <div className="admin-score-options">
              {SCORE_OPTIONS.map((value) => (
                <label className="admin-score-option" key={value}>
                  <input
                    type="radio"
                    name={`score_${question.id}`}
                    value={String(value)}
                    checked={(scores[question.id] ?? 0) === value}
                    onChange={() =>
                      setScores((current) => ({
                        ...current,
                        [question.id]: value,
                      }))
                    }
                    disabled={readOnly}
                  />
                  <span>{formatScore(value)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <div className="admin-grade-total">
        <span>Итого</span>
        <strong>
          {formatScore(total)} / {questions.length}
        </strong>
      </div>

      {readOnly ? (
        <p className="admin-grading__readonly">
          Тест разблокирован. Оценки сохранены для истории, изменить решение
          можно после новой отправки ответов.
        </p>
      ) : (
        <div className="admin-grade-actions">
          <button
            type="submit"
            name="result"
            value="passed"
            className="admin-btn admin-btn--success"
          >
            Сдал
          </button>
          <button
            type="submit"
            name="result"
            value="failed"
            className="admin-btn admin-btn--danger"
          >
            Не сдал
          </button>
        </div>
      )}
    </>
  );

  if (readOnly) {
    return <div className="admin-grading is-readonly">{content}</div>;
  }

  return (
    <form action={gradeTestAction} className="admin-grading">
      <input type="hidden" name="accountId" value={test.accountId} />
      {content}
    </form>
  );
}
