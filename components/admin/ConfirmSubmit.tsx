"use client";

import type { ReactNode } from "react";

type ConfirmSubmitProps = {
  message: string;
  className?: string;
  children: ReactNode;
};

export function ConfirmSubmit({ message, className, children }: ConfirmSubmitProps) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
