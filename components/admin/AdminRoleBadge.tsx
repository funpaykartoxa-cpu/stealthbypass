import { Shield, User } from "@/components/icons";

type AdminRoleBadgeProps = {
  isAdmin: boolean;
  isAllowlisted?: boolean;
};

export function AdminRoleBadge({
  isAdmin,
  isAllowlisted = false,
}: AdminRoleBadgeProps) {
  if (isAllowlisted) {
    return (
      <span
        className="admin-badge admin-badge--allowlist"
        title="Доступ выдан через ADMIN_ACCOUNT_IDS"
      >
        <Shield size={10} />
        Доступ по списку
      </span>
    );
  }

  if (isAdmin) {
    return (
      <span className="admin-badge admin-badge--admin">
        <Shield size={10} />
        Админ
      </span>
    );
  }

  return (
    <span className="admin-badge admin-badge--member">
      <User size={10} />
      Пользователь
    </span>
  );
}
