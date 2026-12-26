"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import type { ActionState } from "@/lib/action-types";

export default function ActionForm({
  action,
  children,
  className,
  compact,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error && (
        <p className={compact ? "formmsg formerror" : "formerror"} role="alert">
          {state.error}
        </p>
      )}
      {state?.success && !compact && (
        <p className="formok" role="status">
          {state.success}
        </p>
      )}
    </form>
  );
}
