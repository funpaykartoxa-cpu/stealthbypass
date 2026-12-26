import { formatScore } from "@/lib/format";
import type { TestRecord } from "@/lib/test-types";

export function TestReview({
  test,
  questions,
  showScores,
}: {
  test: TestRecord;
  questions: Array<{ id: string; prompt: string }>;
  showScores: boolean;
}) {
  return (
    <div className="test-review" data-reveal-group>
      {questions.map((question, index) => {
        const answer = test.answers[question.id]?.trim() ?? "";
        const score = test.scores[question.id] ?? 0;

        return (
          <article className="test-review__item" key={question.id} data-reveal>
            <div className="test-review__head">
              <span className="mono test-review__num">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="test-review__prompt">{question.prompt}</h3>
              {showScores ? (
                <span
                  className={`test-review__score${
                    score >= 1
                      ? " is-full"
                      : score > 0
                        ? " is-partial"
                        : " is-zero"
                  }`}
                >
                  {formatScore(score)} / 1
                </span>
              ) : (
                <span className="test-review__score is-pending">— / 1</span>
              )}
            </div>

            <div className="test-review__answer">
              <span className="test-review__label">Ответ</span>
              <p>{answer || "Ответ не дан."}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
