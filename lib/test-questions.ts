export type TestQuestion = {
  id: string;
  prompt: string;
  expected: string;
};

export const TEST_DURATION_MINUTES = 10;

/** Number of questions shown in one attempt. */
export const TEST_QUESTION_COUNT = 13;

/**
 * Question bank built from the public rules page. Every attempt gets a random
 * subset, so two users (or two attempts) do not see the same test.
 */
export const TEST_QUESTION_BANK: TestQuestion[] = [
  {
    id: "q1",
    prompt: "Сколько бесплатных проверок в день доступно роли User?",
    expected: "3 проверки в день.",
  },
  {
    id: "q2",
    prompt: "Сколько бесплатных проверок в день доступно роли Media?",
    expected: "2 проверки в день.",
  },
  {
    id: "q3",
    prompt: "Во сколько обновляются лимиты бесплатных проверок?",
    expected: "Ежедневно в 02:00.",
  },
  {
    id: "q4",
    prompt: "Сколько выговоров приводит к снятию проверяющего с должности?",
    expected: "3 выговора.",
  },
  {
    id: "q5",
    prompt:
      "Что происходит, если проверяющий не берёт смену по установленному графику?",
    expected: "Проверяющий получает 1 выговор.",
  },
  {
    id: "q6",
    prompt:
      "Что обязан сделать проверяющий, если не может выйти на смену по уважительной причине?",
    expected: "Заранее предупредить куратора.",
  },
  {
    id: "q7",
    prompt:
      "Как нужно оформить тикет, если проверка не была пройдена?",
    expected:
      "Отметить тикет как требующий внимания куратора и указать, на каком этапе остановлена проверка: на программе или папке.",
  },
  {
    id: "q8",
    prompt:
      "Что делать, если игрок предлагает проверяющему купить мод?",
    expected: "Немедленно сообщить руководителю (куратору).",
  },
  {
    id: "q9",
    prompt:
      "Можно ли бесплатно проводить проверку друзьям? Что грозит за нарушение?",
    expected:
      "Нет, бесплатные проверки друзьям запрещены. Нарушение карается снятием с должности.",
  },
  {
    id: "q10",
    prompt:
      "Что делать при спорной ситуации, выходящей за рамки полномочий проверяющего?",
    expected:
      "Обратиться к куратору и дождаться его решения, не принимая самовольных решений.",
  },
  {
    id: "q11",
    prompt: "Сколько бесплатных проверок в день доступно роли Member?",
    expected: "0 проверок: прохождение проверки недоступно.",
  },
  {
    id: "q12",
    prompt:
      "Что происходит, когда у игрока с ролью User или Media закончились бесплатные проверки?",
    expected: "Дальнейшие проверки проводятся на платной основе.",
  },
  {
    id: "q13",
    prompt:
      "При каком возрасте аккаунта Discord проверка не проводится?",
    expected:
      "Если с момента регистрации аккаунта Discord прошло менее 1 месяца.",
  },
  {
    id: "q14",
    prompt: "Какие скриншоты нужно запросить перед проверкой?",
    expected:
      "Скриншот открытого Minecraft с проверкой и скриншот аккаунта Discord.",
  },
  {
    id: "q15",
    prompt: "Что нужно сделать после завершения проверки?",
    expected:
      "Попросить игрока оставить отзыв и подтвердить выполнение тикета.",
  },
  {
    id: "q16",
    prompt: "Что грозит проверяющему за создание конфликта?",
    expected: "1 выговор.",
  },
  {
    id: "q17",
    prompt:
      "Что делать, если проверяющий заметил конфликт?",
    expected:
      "Можно обратиться к куратору. В отдельных случаях, например при выявлении скипнинга, применяются меры по решению администрации.",
  },
  {
    id: "q18",
    prompt:
      "Можно ли использовать должность проверяющего для личной выгоды, мести или давления на игроков?",
    expected:
      "Нет, злоупотребление полномочиями запрещено.",
  },
  {
    id: "q19",
    prompt:
      "Можно ли передавать посторонним личные данные игроков, содержимое тикетов или внутреннюю информацию команды?",
    expected:
      "Нет, это запрещено без разрешения руководства.",
  },
  {
    id: "q20",
    prompt:
      "Разрешено ли угрожать игрокам, провоцировать их или принуждать к действиям вне регламента?",
    expected:
      "Нет, давление на игроков запрещено.",
  },
  {
    id: "q21",
    prompt:
      "Можно ли отметить проверку как выполненную, если она фактически не проводилась?",
    expected:
      "Нет, фиктивные проверки запрещены.",
  },
  {
    id: "q22",
    prompt: "Освобождает ли незнание правил от ответственности?",
    expected:
      "Нет, каждый проверяющий обязан соблюдать правила, а незнание не освобождает от ответственности.",
  },
  {
    id: "q23",
    prompt:
      "Как определяются меры наказания за нарушения, не указанные в матрице ответственности?",
    expected:
      "Руководство определяет меры с учётом обстоятельств.",
  },
];

export const TEST_QUESTION_IDS = new Set(
  TEST_QUESTION_BANK.map((question) => question.id),
);

export function isTestQuestionId(value: unknown): value is string {
  return typeof value === "string" && TEST_QUESTION_IDS.has(value);
}

/**
 * Shuffles the bank and returns the questions for a new attempt.
 */
export function pickTestQuestions(
  count: number = TEST_QUESTION_COUNT,
): TestQuestion[] {
  const pool = [...TEST_QUESTION_BANK];
  const size = Math.min(Math.max(1, Math.trunc(count)), pool.length);

  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = pool[index];
    const target = pool[swapIndex];

    if (!current || !target) continue;
    pool[index] = target;
    pool[swapIndex] = current;
  }

  return pool.slice(0, size);
}

export function getQuestionsByIds(ids: readonly string[]): TestQuestion[] {
  const byId = new Map(
    TEST_QUESTION_BANK.map((question) => [question.id, question]),
  );

  return ids
    .map((id) => byId.get(id))
    .filter((question): question is TestQuestion => Boolean(question));
}

/**
 * Returns the questions stored for a test attempt. Older records without a
 * stored selection fall back to a stable slice of the bank.
 */
export function getQuestionsForTest(test: {
  questionIds?: readonly string[] | null;
}): TestQuestion[] {
  const stored = getQuestionsByIds(test.questionIds ?? []);

  if (stored.length > 0) return stored;

  return TEST_QUESTION_BANK.slice(0, TEST_QUESTION_COUNT);
}

export function getTestMaxScore(
  questionIds?: readonly string[] | null,
): number {
  return questionIds && questionIds.length > 0
    ? questionIds.length
    : TEST_QUESTION_COUNT;
}
