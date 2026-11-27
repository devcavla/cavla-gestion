import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm, scopedActivityIds } from "@/lib/session";
import { budgetScope } from "@/lib/budget";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { createBudget } from "@/server/budget";
import { money } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";
import { CajaTabs } from "../tabs";

const STATUS: Record<string, [string, string]> = {
  BORRADOR: ["Borrador", "badge-accent"],
  APROBADO: ["Aprobado", "badge-ok"],
  CERRADO: ["Cerrado", ""],
};

export default async function Presupuestos({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const u = await requirePermission("finance.read");
  const thisYear = arDay(new Date()).getUTCFullYear();
  const year = Number((await searchParams).anio) || thisYear;
  const scope = scopedActivityIds(u);

  const [budgets, activities, years] = await Promise.all([
    db.budget.findMany({ where: { year, ...budgetScope(u) }, include: { activity: true, lines: true }, orderBy: [{ activityId: "asc" }] }),
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.budget.findMany({ distinct: ["year"], select: { year: true }, orderBy: { year: "desc" } }),
  ]);
  const yearOptions = [...new Set([thisYear, thisYear + 1, ...years.map((y) => y.year)])].sort((a, b) => b - a);
  const categories = await db.cashCategory.findMany();
  const total = (b: (typeof budgets)[number], dir: "INGRESO" | "EGRESO") =>
    b.lines.filter((l) => categories.find((c) => c.id === l.categoryId)?.direction === dir).reduce((t, l) => t + Number(l.amount), 0);
  const missing = activities.filter((a) => !budgets.some((b) => b.activityId === a.id));

  return (
    <div className="space-y-5">
      <h1 className="h1">Presupuesto anual</h1>
      <CajaTabs u={u} active="/admin/caja/presupuesto" />
      <p className="text-sm text-muted">Cada área define su presupuesto del año y la comisión lo aprueba. Una vez aprobado, la caja muestra cuánto se ejecutó contra lo previsto.</p>

      <form className="card flex flex-wrap gap-3 items-end">
        <label className="text-xs text-muted">Año
          <select className="input w-32" name="anio" defaultValue={year}>{yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        </label>
        <button className="btn btn-ghost">Ver</button>
      </form>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Área</th><th>Estado</th><th className="text-right">Ingresos previstos</th><th className="text-right">Egresos previstos</th><th className="text-right">Resultado</th><th>Aprobación</th></tr></thead>
          <tbody>
            {budgets.map((b) => {
              const i = total(b, "INGRESO"), e = total(b, "EGRESO");
              const [label, cls] = STATUS[b.status];
              return (
                <tr key={b.id}>
                  <td><Link className="link font-medium" href={`/admin/caja/presupuesto/${b.id}`}>{b.activity?.name ?? "General del club"}</Link></td>
                  <td><span className={`badge ${cls}`}>{label}</span></td>
                  <td className="text-right text-ok">{money(i)}</td>
                  <td className="text-right text-danger">{money(e)}</td>
                  <td className={`text-right font-semibold ${i - e >= 0 ? "" : "text-danger"}`}>{money(i - e)}</td>
                  <td className="text-xs text-muted">{b.approvedAt ? `${b.approvedBy} · ${b.approvedAt.toLocaleDateString("es-AR", { timeZone: "UTC" })}` : "—"}</td>
                </tr>
              );
            })}
            {budgets.length === 0 && <tr><td colSpan={6} className="text-muted">No hay presupuestos cargados para {year}.</td></tr>}
          </tbody>
        </table>
      </div>

      {hasPerm(u, "finance.manage") && (
        <ActionForm action={createBudget} submit="Crear presupuesto" className="card flex flex-wrap items-end gap-3">
          <div className="w-full">
            <h2 className="h2">Nuevo presupuesto</h2>
            <p className="text-xs text-muted">Si existe el del año anterior, se copian sus partidas para ajustarlas.</p>
          </div>
          <Field label="Año"><input className="input w-28" type="number" name="year" defaultValue={year} required /></Field>
          <Field label="Área">
            <select className="input w-56" name="activityId" defaultValue="" required={!!scope}>
              {!scope && <option value="">General del club</option>}
              {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          {missing.length > 0 && <span className="text-xs text-muted">Sin presupuesto {year}: {missing.map((a) => a.name).join(", ")}</span>}
        </ActionForm>
      )}
    </div>
  );
}
