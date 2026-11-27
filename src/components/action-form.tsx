"use client";
import { useActionState, useEffect, useRef } from "react";

type State = { error?: string; ok?: string } | undefined;

export function ActionForm({
  action,
  children,
  className,
  submit = "Guardar",
  resetOnOk = false,
  confirm,
  submitClass = "btn",
}: {
  action: (s: State, fd: FormData) => Promise<State>;
  children?: React.ReactNode;
  className?: string;
  submit?: string | null;
  resetOnOk?: boolean;
  confirm?: string;
  submitClass?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnOk) ref.current?.reset();
  }, [state, resetOnOk]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {(submit || state) && (
        <div className="flex items-center gap-3 mt-3 col-span-full">
          {submit && <button className={submitClass} disabled={pending}>{pending ? "…" : submit}</button>}
          {state?.error && <span className="text-sm text-danger">{state.error}</span>}
          {state?.ok && !pending && <span className="text-sm text-ok">{state.ok}</span>}
        </div>
      )}
    </form>
  );
}
