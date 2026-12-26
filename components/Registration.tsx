import { RegistrationForm } from "@/components/RegistrationForm";
import { ArrowUpRight, Check, KeyIcon, Lock, Shield, User } from "@/components/icons";

const benefits = [
  {
    icon: User,
    title: "Один профиль",
    text: "Все настройки и параметры привязаны к аккаунту.",
  },
  {
    icon: KeyIcon,
    title: "Лицензии под контролем",
    text: "Сроки, ключи и устройства — в одном месте.",
  },
  {
    icon: Shield,
    title: "Защита данных",
    text: "Хеширование пароля и шифрование соединения.",
  },
];

export function Registration() {
  return (
    <section
      className="section register"
      id="register"
      aria-labelledby="register-title"
    >
      <div className="container">
        <div className="register__grid" data-reveal-group>
          <div className="register__aside" data-reveal>
            <h2 className="register__title" id="register-title">
              Займи свой
              <br />
              <span className="text-accent">доступ.</span>
            </h2>

            <p className="register__desc">
              Создай аккаунт сейчас — и первым получи доступ к панели
              управления, когда она откроется. Без карты и скрытых условий.
            </p>

            <ul className="register__benefits" data-reveal-group>
              {benefits.map((benefit) => (
                <li key={benefit.title} data-reveal>
                  <span className="register__benefit-icon">
                    <benefit.icon size={17} />
                  </span>
                  <div>
                    <strong>{benefit.title}</strong>
                    <span>{benefit.text}</span>
                  </div>
                  <Check size={14} className="register__benefit-check" />
                </li>
              ))}
            </ul>

            <div className="register__meta">
              <div>
                <span className="register__meta-label">Статус</span>
                <span className="register__meta-value">Открыта</span>
              </div>
              <div>
                <span className="register__meta-label">Время</span>
                <span className="register__meta-value">около 40 секунд</span>
              </div>
            </div>

            <div className="register__login-note">
              <Lock size={14} />
              <p>
                Уже есть аккаунт? Войдите в личный кабинет по кнопке «Войти».
              </p>
            </div>
          </div>

          <div className="register__form" data-reveal="right">
            <RegistrationForm />
          </div>
        </div>

        <div className="register__strip" data-reveal>
          <div>
            <span className="mono">Без карты</span>
            <p>Регистрация бесплатная. Данные защищены.</p>
          </div>
          <a href="mailto:support@stealthbypass.xyz" className="register__strip-link">
            Задать вопрос
            <ArrowUpRight size={16} />
          </a>
        </div>
      </div>
    </section>
  );
}
