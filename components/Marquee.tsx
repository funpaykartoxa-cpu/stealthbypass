const items = [
  "Защищённый контур",
  "Управление лицензиями",
  "Единый аккаунт",
  "Мгновенный доступ",
  "Контроль настроек",
  "Поддержка 24/7",
];

export function Marquee() {
  return (
    <div className="marquee">
      <div className="marquee__track" data-reveal-group>
        {items.map((item) => (
          <span className="marquee__item" key={item} data-reveal="fade">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
