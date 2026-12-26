import type { ReactNode } from "react";

type SectionHeadProps = {
  index: string;
  title: ReactNode;
  description?: ReactNode;
  id?: string;
};

export function SectionHead({ index, title, description, id }: SectionHeadProps) {
  return (
    <div className="section-head" data-reveal>
      <span className="mono section-head__index">{index}</span>
      <div className="section-head__row">
        <h2 className="section-head__title" id={id}>
          {title}
        </h2>
        {description ? <p className="section-head__desc">{description}</p> : null}
      </div>
    </div>
  );
}
