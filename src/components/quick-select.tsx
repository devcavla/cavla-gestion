"use client";
import { useActionState } from "react";

type State = { error?: string; ok?: string } | undefined;

/**
 * Desplegable que guarda solo al cambiarlo: un control por fila, sin botón ni formulario a la vista.
 * Lo usan el estado y el responsable de cada línea del plan.
 */
export function QuickSelect({ action, name, value, options, className, title }: {
  action: (s: State, fd: FormData) => Promise<State>;
  /** Nombre del campo que recibe la acción */
  name: string;
  value: string;
  options: { value: string; label: string }[];
  className?: string;
  title?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="shrink-0">
      <select
        name={name}
        defaultValue={value}
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        aria-label={title ?? name}
        title={title}
        className={`max-w-44 truncate rounded-full border px-2.5 py-1 text-xs font-medium outline-none cursor-pointer disabled:opacity-60 ${className ?? ""}`}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {state?.error && <span className="block text-[11px] text-danger">{state.error}</span>}
    </form>
  );
}
