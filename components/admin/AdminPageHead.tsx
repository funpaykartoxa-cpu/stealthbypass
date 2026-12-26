import type { ReactNode } from "react";

type AdminPageHeadProps = {
  title: string;
  description: string;
  actions?: ReactNode;
};

export function AdminPageHead({
  title,
  description,
  actions,
}: AdminPageHeadProps) {
  return (
    <header className="admin-page-head">
      <div>
        <h1 className="admin-page-head__title">{title}</h1>
        <p className="admin-page-head__desc">{description}</p>
      </div>
      {actions ? <div className="admin-page-head__actions">{actions}</div> : null}
    </header>
  );
}
