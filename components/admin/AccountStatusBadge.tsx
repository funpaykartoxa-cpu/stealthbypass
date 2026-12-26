import type { AccountStatus } from "@/lib/accounts";

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span className={`admin-badge admin-badge--${status}`}>
      {status === "active" ? "Активен" : "Заблокирован"}
    </span>
  );
}
