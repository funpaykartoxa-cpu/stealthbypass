export function StoreUnavailableNotice() {
  return (
    <section className="admin-panel admin-notice">
      <span className="mono admin-notice__label">STORAGE UNAVAILABLE</span>
      <h2>Нет подключения к базе данных</h2>
      <p>
        Для работы админ-панели в продакшене задайте{" "}
        <code>DATABASE_URL</code> в переменных окружения проекта.
      </p>
      <p>
        Локально без базы данные читаются из{" "}
        <code>.data/accounts.json</code> автоматически.
      </p>
    </section>
  );
}
