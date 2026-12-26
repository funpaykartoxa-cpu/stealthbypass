import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SectionHead } from "@/components/SectionHead";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Clock,
  IdCard,
  Shield,
  Users,
  YouTube,
  Zap,
} from "@/components/icons";
import { StoreUnavailableError } from "@/lib/errors";
import { getTest } from "@/lib/tests";
import {
  isTestRulesLocked,
  TEST_STATUS_LABELS,
  type TestRecord,
} from "@/lib/test-types";
import { getAdminSession } from "@/lib/admin-auth";
import { getUserSession } from "@/lib/user-auth";

export const metadata: Metadata = {
  title: "Правила для проверяющих",
  description:
    "Роли, бесплатные лимиты проверок, регламент работы и ответственность проверяющих StealthBypass.",
  robots: {
    index: false,
    follow: false,
  },
};

type RoleIcon = "member" | "user" | "media";

type Role = {
  name: string;
  limit: string;
  description: string;
  note: string;
  icon: RoleIcon;
  featured?: boolean;
};

const roles: Role[] = [
  {
    name: "Member",
    limit: "0 проверок",
    description: "Прохождение проверки недоступно.",
    note: "Доступ к проверкам закрыт.",
    icon: "member",
  },
  {
    name: "User",
    limit: "3 проверки в день",
    description: "Выдаётся 3 бесплатные проверки в день.",
    note: "Базовый доступ для игроков.",
    icon: "user",
    featured: true,
  },
  {
    name: "Media",
    limit: "2 проверки в день",
    description: "Выдаётся 2 бесплатные проверки в день.",
    note: "Для представителей медиа.",
    icon: "media",
  },
];

function RoleIconMark({ icon }: { icon: RoleIcon }) {
  if (icon === "member") return <Users size={20} />;
  if (icon === "media") return <YouTube size={20} />;
  return <IdCard size={20} />;
}

type RuleTone = "warn" | "danger" | "info" | "neutral";

type Rule = {
  title: string;
  text: string;
  badge?: string;
  tone?: RuleTone;
  items?: string[];
  link?: string;
};

const rules: Rule[] = [
  {
    title: "Отзыв после проверки",
    text: "После завершения проверки попросите игрока оставить отзыв.",
    link: "https://discord.com/channels/136713883276707761/1024471021348297404",
  },
  {
    title: "Несоблюдение графика",
    text: "Если проверяющий не берёт смену по установленному графику, он получает 1 выговор.",
    badge: "1 выговор",
    tone: "warn",
  },
  {
    title: "Система выговоров",
    text: "При получении 3 выговоров проверяющий снимается с должности.",
    badge: "Снятие с должности",
    tone: "danger",
  },
  {
    title: "Непройденная проверка",
    text: "Если проверка не была пройдена, отметьте тикет как требующий внимания куратора и укажите, на каком этапе была остановлена проверка:",
    items: ["на какой-либо программе;", "на какой-либо папке."],
    badge: "Внимание куратора",
    tone: "info",
  },
  {
    title: "Предложение о покупке мода",
    text: "Если вам предлагают купить мод, немедленно сообщите об этом своему руководителю (куратору).",
    badge: "Обязательный репорт",
    tone: "info",
  },
  {
    title: "Создание конфликтов",
    text: "Если проверяющий сам вступил в конфликт, он получает 1 выговор.",
    badge: "1 выговор",
    tone: "warn",
  },
  {
    title: "Обнаружение конфликтов",
    text: "Если вы заметили конфликт, вы можете обратиться к куратору. В отдельных случаях, например при выявлении скипнинга, предусмотрены соответствующие меры согласно решению администрации.",
    badge: "По решению администрации",
    tone: "neutral",
  },
  {
    title: "Запрет на злоупотребление полномочиями",
    text: "Запрещено использовать должность проверяющего для личной выгоды, мести, давления на игроков или получения преимуществ.",
  },
  {
    title: "Запрет на разглашение информации",
    text: "Запрещено передавать посторонним лицам личные данные игроков, содержимое тикетов и внутреннюю информацию команды без разрешения руководства.",
  },
  {
    title: "Соблюдение графика",
    text: "Если проверяющий не может выйти на смену по уважительной причине, он обязан заранее предупредить куратора.",
  },
  {
    title: "Запрет на давление на игроков",
    text: "Запрещено угрожать игрокам, провоцировать их или принуждать к действиям, не предусмотренным регламентом проверки.",
  },
  {
    title: "Запрет на фиктивные проверки",
    text: "Запрещено отмечать проверку как выполненную, если она фактически не проводилась.",
  },
  {
    title: "Запрет на самовольные решения",
    text: "Проверяющему запрещено самостоятельно принимать решения, выходящие за рамки его полномочий или установленного регламента. При возникновении спорных ситуаций необходимо обратиться к куратору и дождаться его решения.",
    badge: "Только через куратора",
    tone: "neutral",
  },
];

const responsibilities = [
  "За несоблюдение графика — 1 выговор.",
  "За создание конфликта — 1 выговор.",
  "За получение 3 выговоров — снятие с должности.",
  "За бесплатные проверки друзьям — снятие с должности.",
  "За остальные нарушения меры наказания определяются руководством с учётом обстоятельств.",
];

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const [session, adminSession] = await Promise.all([
    getUserSession(),
    getAdminSession(),
  ]);

  if (!session && !adminSession) {
    redirect("/login?error=rules-required&next=%2Frules");
  }

  const adminOnly = !session && adminSession !== null;
  let test: TestRecord | null = null;

  if (session) {
    try {
      test = await getTest(session.accountId);
    } catch (error) {
      if (!(error instanceof StoreUnavailableError)) throw error;
    }
  }

  if (session && isTestRulesLocked(test)) {
    redirect("/test");
  }

  return (
    <div className="rules">
      <div className="container">
        <header className="rules__hero">
          <Link href="/" className="legal__back">
            ← На главную
          </Link>
          <h1 className="rules__title">Роли и правила для проверяющих</h1>
          <p className="rules__lead">
            Кто может проходить проверку, сколько бесплатных проверок доступно в
            день и за что начисляются выговоры.
          </p>

          <div className="rules__stats">
            <div className="rules__stat">
              <span className="mono rules__stat-value">13</span>
              <span className="rules__stat-label">правил регламента</span>
            </div>
            <div className="rules__stat">
              <span className="mono rules__stat-value">3</span>
              <span className="rules__stat-label">выговора до снятия</span>
            </div>
            <div className="rules__stat">
              <span className="mono rules__stat-value">02:00</span>
              <span className="rules__stat-label">обновление лимитов</span>
            </div>
          </div>

          <nav className="rules__jump" aria-label="Разделы правил">
            <a href="#roles" className="rules__jump-link">
              <span className="mono">01</span>
              Роли
            </a>
            <a href="#rules" className="rules__jump-link">
              <span className="mono">02</span>
              Правила
            </a>
            <a href="#extra" className="rules__jump-link">
              <span className="mono">03</span>
              Дополнительно
            </a>
            <a href="#responsibility" className="rules__jump-link">
              <span className="mono">04</span>
              Ответственность
            </a>
          </nav>
        </header>

        <section className="rules__section" id="roles">
          <SectionHead
            index="01"
            title="Роли"
            description="От роли зависит, доступна ли проверка и сколько бесплатных попыток можно использовать за день."
          />

          <div className="roles__grid" data-reveal-group>
            {roles.map((role) => (
              <article
                className={`role-card role-card--${role.icon}${
                  role.featured ? " role-card--featured" : ""
                }`}
                key={role.name}
                data-reveal
              >
                <div className="role-card__top">
                  <span className="role-card__icon">
                    <RoleIconMark icon={role.icon} />
                  </span>
                  {role.featured ? (
                    <span className="tag role-card__tag">Базовый доступ</span>
                  ) : (
                    <span className="mono role-card__code">Роль</span>
                  )}
                </div>
                <h3 className="role-card__name">{role.name}</h3>
                <p className="role-card__limit mono">{role.limit}</p>
                <p className="role-card__description">{role.description}</p>
                <span className="role-card__note">{role.note}</span>
              </article>
            ))}
          </div>

          <div className="rules-note" data-reveal>
            <span className="rules-note__icon">
              <Clock size={19} />
            </span>
            <p className="rules-note__text">
              <strong>Обновление лимитов.</strong> Количество оставшихся
              бесплатных проверок для ролей «User» и «Media» обновляется
              ежедневно в 02:00.
            </p>
            <span className="mono rules-note__time">Ежедневно, 02:00</span>
          </div>
        </section>

        <section className="rules__section" id="rules">
          <SectionHead
            index="02"
            title="Правила для проверяющих"
            description="Обязательный порядок работы, границы полномочий и действия при спорных ситуациях."
          />

          <div className="rules-grid" data-reveal-group>
            {rules.map((rule, index) => (
              <article
                className={`rule-card${rule.tone ? ` rule-card--${rule.tone}` : ""}`}
                key={rule.title}
                data-reveal
              >
                <span className="mono rule-card__num">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="rule-card__body">
                  <div className="rule-card__head">
                    <h3 className="rule-card__title">{rule.title}</h3>
                    {rule.badge ? (
                      <span className={`rule-badge rule-badge--${rule.tone ?? "neutral"}`}>
                        {rule.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="rule-card__text">{rule.text}</p>
                  {rule.items ? (
                    <ul className="rule-card__list">
                      {rule.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                  {rule.link ? (
                    <a
                      className="rule-card__link"
                      href={rule.link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Открыть Reviews в Discord
                      <ArrowUpRight size={15} />
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="rules__section" id="extra">
          <SectionHead
            index="03"
            title="Дополнительно"
            description="Отдельные ограничения, которые действуют поверх основного регламента."
          />

          <div className="extras__grid" data-reveal-group>
            <article className="extra-card" data-reveal>
              <span className="extra-card__icon extra-card__icon--danger">
                <Users size={20} />
              </span>
              <h3 className="extra-card__title">Бесплатные проверки для друзей</h3>
              <p className="extra-card__text">
                Запрещено проводить проверки своим друзьям бесплатно.
              </p>
              <span className="extra-card__penalty">
                Нарушение карается снятием с должности проверяющего.
              </span>
            </article>

            <article className="extra-card" data-reveal>
              <span className="extra-card__icon">
                <Zap size={20} />
              </span>
              <h3 className="extra-card__title">Исчерпание бесплатного лимита</h3>
              <p className="extra-card__text">
                Если у игрока с ролью «User» или «Media» закончились бесплатные
                проверки, дальнейшие проверки не проводятся.
              </p>
            </article>

            <article className="extra-card" data-reveal>
              <span className="extra-card__icon">
                <Clock size={20} />
              </span>
              <h3 className="extra-card__title">Возраст аккаунта Discord</h3>
              <p className="extra-card__text">
                Если с момента регистрации аккаунта Discord прошло менее 1
                месяца, проверка не проводится.
              </p>
              <div className="extra-card__checklist">
                <span className="mono extra-card__checklist-title">
                  Запросить перед проверкой
                </span>
                <ul>
                  <li>Discord + Программа + Minecraft на одном скрине</li>
                </ul>
              </div>
            </article>
          </div>
        </section>

        <section className="rules__section" id="responsibility">
          <SectionHead
            index="04"
            title="Ответственность"
            description="Меры применяются за нарушения регламента и незнание правил не отменяют."
          />

          <div className="responsibility" data-reveal-group>
            <div className="responsibility__panel" data-reveal>
              <div className="responsibility__head">
                <span className="responsibility__icon">
                  <Shield size={19} />
                </span>
                <span className="mono">Меры</span>
              </div>
              <ul className="responsibility__list">
                {responsibilities.map((item, index) => (
                  <li key={item}>
                    <span className="mono responsibility__num">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <aside className="rules-warning" data-reveal>
              <span className="rules-warning__icon">
                <AlertTriangle size={22} />
              </span>
              <p className="mono rules-warning__label">Обязательно</p>
              <p className="rules-warning__text">
                Каждый проверяющий обязан соблюдать установленные правила.
                Незнание правил не освобождает от ответственности.
              </p>
              <span className="rules-warning__code mono">Регламент обязателен</span>
            </aside>
          </div>
        </section>

        <div className="rules__cta" data-reveal>
          <div>
            <h2 className="rules__cta-title">
              {adminOnly ? "Правила открыты" : "Готовы подтвердить знания?"}
            </h2>
            <p className="rules__cta-text">
              {adminOnly
                ? "Вы вошли в панель администратора. Регламент доступен без теста, а результаты проверок — в разделе «Тесты»."
                : `Пройдите тест по правилам. Сейчас статус: ${
                    test ? TEST_STATUS_LABELS[test.status] : "тест не начат"
                  }. После запуска доступ к этой странице закроется до разблокировки администратором.`}
            </p>
          </div>
          {adminOnly ? (
            <Link href="/admin" className="btn btn--primary">
              В админ-панель
              <ArrowUpRight size={17} />
            </Link>
          ) : (
            <Link href="/test" className="btn btn--primary">
              {test?.status === "unlocked" ? "Пройти тест заново" : "Пройти тест"}
              <ArrowRight size={17} />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
