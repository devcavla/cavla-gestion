import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { cashScopeWhere, totalsFor } from "@/lib/cash";
import { parseDay, addDays, money } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";
import { CajaTabs } from "../tabs";

/** Barra proporcional simple (sin librería de gráficos) */
function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return <div className="h-2 rounded-full bg-border overflow-hidden"><div className="h-full rounded-full" style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, background: color }} /></div>;
}

export default async function Reportes({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const u = await requirePermission("finance.read");
  const sp = await searchParams;
  const today = arDay(new Date());
  const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const range: Prisma.DateTimeFilter = {};
  try { range.gte = sp.desde ? parseDay(sp.desde) : yearStart; } catch { range.gte = yearStart; }
  try { if (sp.hasta) range.lt = addDays(parseDay(sp.hasta), 1); } catch { /* sin tope */ }

  const where: Prisma.CashMovementWhereInput = { ...cashScopeWhere(u), date: range, voidedAt: null };
  const [totals, byCategory, byActivity, rows, categories, activities] = await Promise.all([
    totalsFor(where),
    db.cashMovement.groupBy({ by: ["categoryId", "direction"], where, _sum: { amount: true } }),
    db.cashMovement.groupBy({ by: ["activityId", "direction"], where, _sum: { amount: true } }),
    db.cashMovement.findMany({ where, select: { date: true, direction: true, amount: true } }),
    db.cashCategory.findMany(),
    db.activity.findMany({ select: { id: true, name: true, color: true } }),
  ]);

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";
  const act = (id: string | null) => activities.find((a) => a.id === id);

  const cats = byCategory.map((r) => ({ name: catName(r.categoryId), direction: r.direction, total: Number(r._sum.amount ?? 0) })).sort((a, b) => b.total - a.total);
  const maxCat = Math.max(1, ...cats.map((c) => c.total));

  const areas = Object.values(
    byActivity.reduce<Record<string, { name: string; color: string; ingresos: number; egresos: number }>>((m, r) => {
      const a = act(r.activityId);
      const k = r.activityId ?? "-";
      m[k] ??= { name: a?.name ?? "Sin área / general", color: a?.color ?? "#5d6680", ingresos: 0, egresos: 0 };
      m[k][r.direction === "INGRESO" ? "ingresos" : "egresos"] += Number(r._sum.amount ?? 0);
      return m;
    }, {}),
  ).sort((a, b) => b.ingresos - b.egresos - (a.ingresos - a.egresos));

  // Por mes, para ver la estacionalidad (verano e invierno son los picos del club)
  const months = Object.entries(
    rows.reduce<Record<string, { ingresos: number; egresos: number }>>((m, r) => {
      const k = r.date.toISOString().slice(0, 7);
      m[k] ??= { ingresos: 0, egresos: 0 };
      m[k][r.direction === "INGRESO" ? "ingresos" : "egresos"] += Number(r.amount);
      return m;
    }, {}),
  ).sort(([a], [b]) => a.localeCompare(b));
  const maxMonth = Math.max(1, ...months.map(([, v]) => Math.max(v.ingresos, v.egresos)));
  const monthLabel = (k: string) => new Date(`${k}-02T00:00:00Z`).toLocaleDateString("es-AR", { month: "short", year: "2-digit", timeZone: "UTC" });

  return (
    <div className="space-y-5">
      <h1 className="h1">Reportes económicos</h1>
      <CajaTabs u={u} active="/admin/caja/reportes" />

      <form className="card flex flex-wrap gap-3 items-end">
        <label className="text-xs text-muted">Desde<input className="input w-40" type="date" name="desde" defaultValue={sp.desde ?? yearStart.toISOString().slice(0, 10)} /></label>
        <label className="text-xs text-muted">Hasta<input className="input w-40" type="date" name="hasta" defaultValue={sp.hasta} /></label>
        <button className="btn btn-ghost">Ver</button>
      </form>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card"><div className="text-sm text-muted">Ingresos</div><div className="text-2xl font-semibold text-ok">{money(totals.ingresos)}</div></div>
        <div className="card"><div className="text-sm text-muted">Egresos</div><div className="text-2xl font-semibold text-danger">{money(totals.egresos)}</div></div>
        <div className="card"><div className="text-sm text-muted">Resultado</div><div className={`text-2xl font-semibold ${totals.saldo >= 0 ? "text-brand" : "text-danger"}`}>{money(totals.saldo)}</div></div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card space-y-3">
          <h2 className="h2">Por categoría</h2>
          {cats.length === 0 && <p className="text-sm text-muted">Sin movimientos en el período.</p>}
          {cats.map((c) => (
            <div key={c.name + c.direction}>
              <div className="flex justify-between text-sm"><span>{c.name}</span><span className={c.direction === "INGRESO" ? "text-ok" : "text-danger"}>{money(c.total)}</span></div>
              <Bar value={c.total} max={maxCat} color={c.direction === "INGRESO" ? "var(--ok)" : "var(--danger)"} />
            </div>
          ))}
        </div>

        <div className="card space-y-3">
          <h2 className="h2">Por área</h2>
          <p className="text-xs text-muted">Cuánto deja y cuánto cuesta cada área en el período.</p>
          <table className="table text-sm">
            <thead><tr><th>Área</th><th className="text-right">Ingresos</th><th className="text-right">Egresos</th><th className="text-right">Resultado</th></tr></thead>
            <tbody>
              {areas.map((a) => {
                const r = a.ingresos - a.egresos;
                return (
                  <tr key={a.name}>
                    <td><span className="badge" style={{ background: `${a.color}1a`, color: a.color }}>{a.name}</span></td>
                    <td className="text-right text-ok">{money(a.ingresos)}</td>
                    <td className="text-right text-danger">{money(a.egresos)}</td>
                    <td className={`text-right font-semibold ${r >= 0 ? "" : "text-danger"}`}>{money(r)}</td>
                  </tr>
                );
              })}
              {areas.length === 0 && <tr><td colSpan={4} className="text-muted">Sin datos.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="h2">Mes a mes</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {months.map(([k, v]) => (
            <div key={k} className="min-w-16 text-center text-[11px]">
              <div className="flex items-end justify-center gap-1 h-28">
                <div className="w-4 bg-ok rounded-t" style={{ height: `${(v.ingresos / maxMonth) * 100}%` }} title={`Ingresos ${money(v.ingresos)}`} />
                <div className="w-4 bg-danger rounded-t" style={{ height: `${(v.egresos / maxMonth) * 100}%` }} title={`Egresos ${money(v.egresos)}`} />
              </div>
              <div className="capitalize mt-1">{monthLabel(k)}</div>
              <div className={v.ingresos - v.egresos >= 0 ? "text-ok" : "text-danger"}>{money(v.ingresos - v.egresos)}</div>
            </div>
          ))}
          {months.length === 0 && <p className="text-sm text-muted">Sin movimientos.</p>}
        </div>
        <div className="flex gap-4 text-xs text-muted"><span className="flex items-center gap-1"><span className="w-3 h-3 bg-ok rounded inline-block" /> Ingresos</span><span className="flex items-center gap-1"><span className="w-3 h-3 bg-danger rounded inline-block" /> Egresos</span></div>
      </div>
    </div>
  );
}
