"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export default function SubmitButton({
  children,
  className = "btn primary",
  pendingText,
  title,
}: {
  children: ReactNode;
  className?: string;
  pendingText?: string;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} title={title}>
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}
