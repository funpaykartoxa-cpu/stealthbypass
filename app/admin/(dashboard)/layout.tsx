import type { ReactNode } from "react";
import { AdminTopbar } from "@/app/admin/(dashboard)/AdminTopbar";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdmin();
  const today = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="admin-shell">
      <AdminTopbar username={session.username} today={today} />
      <main id="main" className="admin-content">
        {children}
      </main>
    </div>
  );
}
