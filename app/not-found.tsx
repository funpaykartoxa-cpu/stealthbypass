import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found">
      <div className="not-found__inner">
        <h1>Страница<br />не найдена.</h1>
        <p>Похоже, этот маршрут не существует или был перемещён.</p>
        <Link href="/" className="btn btn--primary">
          Вернуться на главную
        </Link>
      </div>
    </main>
  );
}
