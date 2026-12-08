"use client";
import { useActionState } from "react";
import { bulkMembers, type BulkState } from "@/server/members";
import { BULK_COLUMNS } from "@/lib/bulk-members";
import { Field } from "@/components/field";

const BADGE: Record<string, string> = { nueva: "badge-ok", existente: "badge", error: "badge-danger" };
const EJEMPLO = "Pérez\tJuana\t52176985\t14/03/2016\tmama@mail.com\t2944 55-1234\nGómez\tTomás\t51840222\t02/11/2015";

export function BulkForm({ groups, categories, nextNumber }: { groups: { id: string; label: string }[]; categories: string[]; nextNumber: number }) {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkMembers, undefined);
  const rows = state?.rows ?? [];
  const nNew = rows.filter((r) => r.state === "nueva").length;
  const nEnroll = rows.filter((r) => r.state !== "error").length;

  return (
    <form action={action} className="space-y-4">
      <div className="card space-y-4">
        <div>
          <h2 className="h2">Pegá las filas de la planilla</h2>
          <p className="text-sm text-muted mt-1">
            Una persona por línea, en este orden: <b>{BULK_COLUMNS.join(" · ")}</b>. Las tres últimas son opcionales.
            Si copiás desde Excel o Google Sheets se pega así solo; también sirven las filas separadas por punto y coma o coma.
            Si la primera fila es el encabezado, se ignora.
          </p>
        </div>
        <textarea className="input font-mono text-xs" name="rows" rows={10} required defaultValue="" placeholder={EJEMPLO} spellCheck={false} maxLength={1500} />

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Categoría de todos">
            <select className="input" name="category" defaultValue={categories.includes("No socio") ? "No socio" : categories[0]}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Nº socio titular (opcional)">
            <input className="input" type="number" name="holderNumber" placeholder="para cargarlos a un grupo familiar" />
          </Field>
          <Field label="Inscribir a todos en" className="sm:col-span-2">
            <select className="input" name="groupId" defaultValue="">
              <option value="">— no inscribir en ningún grupo —</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </Field>
        </div>
        <p className="text-xs text-muted">
          El nº de socio se asigna solo, a partir del {nextNumber}; después se puede cambiar en cada ficha.
          A quien ya tenga ficha (mismo DNI) no se le toca nada: sólo se lo inscribe en el grupo, si elegiste uno.
        </p>

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
          <button name="confirm" value="" className="btn btn-ghost" disabled={pending}>{pending ? "…" : "Revisar"}</button>
          {rows.length > 0 && !state?.done && (
            <button name="confirm" value="on" className="btn" disabled={pending}>
              {nNew > 0 ? `Cargar ${nNew} ficha${nNew === 1 ? "" : "s"}` : `Inscribir ${nEnroll}`}
            </button>
          )}
          {state?.error && <span className="text-sm text-danger">{state.error}</span>}
          {state?.ok && !pending && <span className={`text-sm ${state.done ? "text-ok font-medium" : "text-muted"}`}>{state.ok}</span>}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="card p-0 overflow-x-auto">
          <table className="table">
            <thead><tr><th>Línea</th><th>Apellido y nombre</th><th>DNI</th><th>Nº</th><th>Qué pasa</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.line}>
                  <td className="text-muted">{r.line}</td>
                  <td className="whitespace-nowrap">{r.name}</td>
                  <td>{r.dni || "—"}</td>
                  <td>{r.number ?? "—"}</td>
                  <td><span className={`badge ${BADGE[r.state]}`}>{r.state === "nueva" ? "nueva" : r.state === "existente" ? "ya existe" : "problema"}</span> <span className="text-muted">{r.detail}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}
