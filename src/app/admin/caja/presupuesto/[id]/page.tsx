import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, hasPerm, scopedActivityIds } from "@/lib/session";
import { budgetExecution } from "@/lib/budget";
import { ActionForm } from "@/components/action-form";
import { saveLine, approveBudget, setBudgetStatus, saveBudgetNotes, saveApprovalLimit } from "@/server/budget";
import { money } from "@/lib/dates";
import { CajaTabs } from "../../tabs";

export default async function BudgetDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("finance.read");
  const { id } = await params;
  const budget = await db.budget.findUnique({ where: { id }, select: { activityId: true } });
  const scope = scopedActivityIds(u);
  if (!budget || (scope && (!budget.activityId || !scope.includes(budget.activityId)))) notFound();

  const { budget: b, lines, unplanned, totals } = await budgetExecution(id);
  const categories = await db.cashCategory.findMany({ where: { active: true }, orderBy: [{ direction: "asc" }, { order: "asc" }] });
  const draft = b.status === "BORRADOR";
  const canEdit = draft && hasPerm(u, "finance.manage");
  const canApprove = hasPerm(u, "budget.approve");
  const catName = (cid: string) => categories.find((c) => c.id === cid)?.name ?? "Categoría dada de baja";

  const Row = ({ l }: { l: (typeof lines)[number] }) => (
    <tr className={l.over ? "bg-danger/5" : ""}>
      <td>{l.category}</td>
      <td className="text-right">{money(l.budgeted)}</td>
      <td className="text-right">{money(l.executed)}</td>
      <td className="text-right">
        <div className="h-2 w-28 ml-auto rounded-full bg-border overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, l.pct)}%`, background: l.over ? "var(--danger)" : l.direction === "INGRESO" ? "var(--ok)" : "var(--brand)" }} />
        </div>
        <span className="text-[11px] text-muted">{l.pct}%</span>
      </td>
      <td className={`text-right font-medium ${l.over ? "text-danger" : ""}`}>
        {l.direction === "EGRESO" ? (l.over ? `Excedido ${money(-l.available)}` : `Queda ${money(l.available)}`) : l.available <= 0 ? `Superado ${money(-l.available)}` : `Falta ${money(l.available)}`}
      </td>
    </tr>
  );

  return (
    <div className="space-y-5">
      <Link href="/admin/caja/presupuesto" className="link text-sm">← Presupuestos</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">Presupuesto {b.year} · {b.activity?.name ?? "General del club"}</h1>
        <span className={`badge ${b.status === "APROBADO" ? "badge-ok" : b.status === "BORRADOR" ? "badge-accent" : ""}`}>{b.status}</span>
      </div>
      <CajaTabs u={u} active="/admin/caja/presupuesto" />

      <div className="card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-60">
          <h2 className="h2">Gastos preaprobados</h2>
          <p className="text-xs text-muted">
            Hasta este monto, un gasto del área queda autorizado de antemano. Por encima, espera a la comisión directiva antes de contar en la caja.
            {b.autoApproveLimit == null && " Vacío = sin control: todos los gastos pasan directo."}
          </p>
        </div>
        {canApprove ? (
          <ActionForm action={saveApprovalLimit.bind(null, b.id)} submit="Guardar" submitClass="btn btn-ghost btn-sm" className="flex items-end gap-2">
            <label><span className="label">Monto preaprobado</span><input className="input w-44" type="number" step="0.01" min="0" name="autoApproveLimit" defaultValue={b.autoApproveLimit ? String(b.autoApproveLimit) : ""} placeholder="Sin límite" /></label>
          </ActionForm>
        ) : (
          <span className="text-sm">{b.autoApproveLimit == null ? "Sin control" : `Hasta ${money(Number(b.autoApproveLimit))}`}</span>
        )}
      </div>

      {b.approvedAt && <p className="text-sm text-muted">Aprobado el {b.approvedAt.toLocaleDateString("es-AR", { timeZone: "UTC" })} · {b.approvedBy}</p>}

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="card"><div className="text-xs text-muted">Ingresos previstos</div><div className="text-xl font-semibold text-ok">{money(totals.ingresosBudget)}</div><div className="text-xs text-muted">real {money(totals.ingresosReal)}</div></div>
        <div className="card"><div className="text-xs text-muted">Egresos previstos</div><div className="text-xl font-semibold text-danger">{money(totals.egresosBudget)}</div><div className="text-xs text-muted">real {money(totals.egresosReal)}</div></div>
        <div className="card"><div className="text-xs text-muted">Resultado previsto</div><div className="text-xl font-semibold">{money(totals.ingresosBudget - totals.egresosBudget)}</div></div>
        <div className="card"><div className="text-xs text-muted">Resultado real</div><div className={`text-xl font-semibold ${totals.ingresosReal - totals.egresosReal >= 0 ? "text-brand" : "text-danger"}`}>{money(totals.ingresosReal - totals.egresosReal)}</div></div>
      </div>

      {(["INGRESO", "EGRESO"] as const).map((dir) => {
        const rows = lines.filter((l) => l.direction === dir);
        return (
          <div key={dir} className="card p-0 overflow-x-auto">
            <h2 className="h2 p-4 pb-0">{dir === "INGRESO" ? "Ingresos" : "Egresos"}</h2>
            <table className="table">
              <thead><tr><th>Categoría</th><th className="text-right">Presupuestado</th><th className="text-right">Ejecutado</th><th className="text-right">Avance</th><th className="text-right">Situación</th></tr></thead>
              <tbody>
                {rows.map((l) => <Row key={l.categoryId} l={l} />)}
                {rows.length === 0 && <tr><td colSpan={5} className="text-muted">Sin partidas.</td></tr>}
              </tbody>
            </table>
          </div>
        );
      })}

      {unplanned.length > 0 && (
        <div className="card border-accent">
          <h2 className="h2">Fuera de presupuesto</h2>
          <p className="text-sm text-muted">Hubo movimientos en categorías que este presupuesto no previó:</p>
          <ul className="text-sm mt-2 space-y-1">
            {unplanned.map((x) => <li key={x.categoryId}>{catName(x.categoryId)}: <b>{money(x.executed)}</b></li>)}
          </ul>
        </div>
      )}

      {canEdit && (
        <div className="card space-y-3">
          <h2 className="h2">Cargar partidas</h2>
          <p className="text-xs text-muted">Poné el monto anual de cada categoría. Un monto en 0 quita la partida.</p>
          <div className="grid md:grid-cols-2 gap-3">
            {categories.map((c) => {
              const cur = lines.find((l) => l.categoryId === c.id);
              return (
                <ActionForm key={c.id} action={saveLine.bind(null, b.id)} submit="✓" submitClass="btn btn-ghost btn-sm" className="flex items-end gap-2">
                  <input type="hidden" name="categoryId" value={c.id} />
                  <label className="flex-1"><span className="label">{c.name} <span className={c.direction === "INGRESO" ? "text-ok" : "text-danger"}>({c.direction === "INGRESO" ? "ingreso" : "egreso"})</span></span>
                    <input className="input" type="number" step="0.01" min="0" name="amount" defaultValue={cur ? cur.budgeted : 0} /></label>
                </ActionForm>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <ActionForm action={saveBudgetNotes.bind(null, b.id)} submit={hasPerm(u, "finance.manage") ? "Guardar" : null} className="card">
          <h2 className="h2 mb-2">Notas</h2>
          <textarea className="input" name="notes" rows={4} defaultValue={b.notes ?? ""} disabled={!hasPerm(u, "finance.manage")} placeholder="Supuestos, prioridades del año, obras previstas…" maxLength={1500} />
        </ActionForm>

        {canApprove && (
          <div className="card space-y-3">
            <h2 className="h2">Aprobación</h2>
            {draft ? (
              <ActionForm action={approveBudget.bind(null, b.id)} submit="Aprobar presupuesto" className="space-y-2">
                <input className="input" name="approvedBy" placeholder="Acta o reunión (ej. Acta CD 12/2026)" required maxLength={200} />
                <p className="text-xs text-muted">Una vez aprobado queda como referencia del año y no se edita.</p>
              </ActionForm>
            ) : (
              <div className="flex flex-wrap gap-2">
                {b.status === "APROBADO" && <ActionForm action={setBudgetStatus.bind(null, b.id, "BORRADOR")} submit="Volver a borrador" submitClass="btn btn-ghost btn-sm" confirm="¿Reabrir el presupuesto para editarlo?" />}
                {b.status === "APROBADO" && <ActionForm action={setBudgetStatus.bind(null, b.id, "CERRADO")} submit="Cerrar ejercicio" submitClass="btn btn-sm" confirm="¿Cerrar el ejercicio? No se podrá reabrir." />}
                {b.status === "CERRADO" && <p className="text-sm text-muted">Ejercicio cerrado.</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
