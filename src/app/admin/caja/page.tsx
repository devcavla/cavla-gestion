import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, hasPerm, scopedActivityIds } from "@/lib/session";
import { cashScopeWhere, totalsFor, accountBalances } from "@/lib/cash";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveMovement, voidMovement, decideApproval } from "@/server/cash";
import { displayDay, parseDay, addDays, money } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";
import { CajaTabs, Money } from "./tabs";

const PAGE = 50;

export default async function Caja({ searchParams }: { searchParams: Promise<{ tipo?: string; cat?: string; cuenta?: string; area?: string; desde?: string; hasta?: string; q?: string; page?: string }> }) {
  const u = await requirePermission("finance.read");
  const sp = await searchParams;
  const p = Math.max(1, Number(sp.page) || 1);
  const scope = scopedActivityIds(u);
  const manage = hasPerm(u, "finance.manage");
  const canApprove = hasPerm(u, "budget.approve");

  const today = arDay(new Date());
  const firstOfMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const range: Prisma.DateTimeFilter = {};
  try { range.gte = sp.desde ? parseDay(sp.desde) : firstOfMonth; } catch { range.gte = firstOfMonth; }
  try { if (sp.hasta) range.lt = addDays(parseDay(sp.hasta), 1); } catch { /* sin tope */ }

  const where: Prisma.CashMovementWhereInput = {
    ...cashScopeWhere(u),
    date: range,
    ...(sp.tipo === "INGRESO" || sp.tipo === "EGRESO" ? { direction: sp.tipo } : {}),
    ...(sp.cat ? { categoryId: sp.cat } : {}),
    ...(sp.cuenta ? { accountId: sp.cuenta } : {}),
    ...(sp.area ? { activityId: sp.area } : {}),
    ...(sp.q ? { concept: { contains: sp.q, mode: "insensitive" } } : {}),
  };

  const [rows, count, totals, accounts, categories, activities, balances] = await Promise.all([
    db.cashMovement.findMany({
      where, include: { account: true, category: true, activity: { select: { name: true, color: true } }, member: { select: { number: true, firstName: true, lastName: true } }, payment: { select: { bookingId: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (p - 1) * PAGE, take: PAGE,
    }),
    db.cashMovement.count({ where }),
    totalsFor(where),
    db.cashAccount.findMany({ where: { active: true }, orderBy: { order: "asc" } }),
    db.cashCategory.findMany({ where: { active: true }, orderBy: [{ direction: "asc" }, { order: "asc" }] }),
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    scope ? Promise.resolve(null) : accountBalances(),
  ]);
  const qs = (over: Record<string, string | number | undefined>) => ({ query: { ...sp, ...over } });

  return (
    <div className="space-y-5">
      <h1 className="h1">Caja</h1>
      <CajaTabs u={u} active="/admin/caja" />

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card"><div className="text-sm text-muted">Ingresos del período</div><div className="text-2xl font-semibold text-ok">{money(totals.ingresos)}</div></div>
        <div className="card"><div className="text-sm text-muted">Egresos del período</div><div className="text-2xl font-semibold text-danger">{money(totals.egresos)}</div></div>
        <div className="card"><div className="text-sm text-muted">Resultado</div><div className={`text-2xl font-semibold ${totals.saldo >= 0 ? "text-brand" : "text-danger"}`}>{money(totals.saldo)}</div></div>
      </div>

      {balances && (
        <div className="card">
          <h2 className="h2 mb-2">Saldo por cuenta</h2>
          <div className="flex flex-wrap gap-6 text-sm">
            {balances.map((a) => (
              <div key={a.id}><div className="text-muted text-xs">{a.name}</div><div className={`text-lg font-semibold ${a.balance < 0 ? "text-danger" : ""}`}>{money(a.balance)}</div></div>
            ))}
          </div>
          <p className="text-xs text-muted mt-2">Saldo inicial de cada cuenta + ingresos − egresos. Los movimientos anulados no cuentan.</p>
        </div>
      )}

      {manage && (
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Cargar movimiento</summary>
          <ActionForm action={saveMovement} submit="Registrar" resetOnOk className="grid sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-4">
            <Field label="Fecha"><input className="input" type="date" name="date" defaultValue={today.toISOString().slice(0, 10)} required /></Field>
            <Field label="Tipo"><select className="input" name="direction"><option value="EGRESO">Egreso</option><option value="INGRESO">Ingreso</option></select></Field>
            <Field label="Monto"><input className="input" type="number" step="0.01" min="0.01" name="amount" required /></Field>
            <Field label="Cuenta"><select className="input" name="accountId">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
            <Field label="Categoría">
              <select className="input" name="categoryId">
                <optgroup label="Egresos">{categories.filter((c) => c.direction === "EGRESO").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                <optgroup label="Ingresos">{categories.filter((c) => c.direction === "INGRESO").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
              </select>
            </Field>
            <Field label={scope ? "Área" : "Área (opcional)"}>
              <select className="input" name="activityId" required={!!scope} defaultValue="">
                {!scope && <option value="">Sin área / general</option>}
                {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <Field label="Nº de socio (opcional)"><input className="input" type="number" name="memberNumber" /></Field>
            <Field label="Concepto" className="sm:col-span-2"><input className="input" name="concept" required placeholder="ej. Compra de leña para el refugio" maxLength={200} /></Field>
            <Field label="Comprobante (opcional)"><input className="text-sm" type="file" name="file" accept="application/pdf,image/*" /></Field>
            <Field label="Notas" className="sm:col-span-2"><input className="input" name="notes" maxLength={1500} /></Field>
          </ActionForm>
        </details>
      )}

      <form className="card flex flex-wrap gap-3 items-end">
        <label className="text-xs text-muted">Desde<input className="input w-40" type="date" name="desde" defaultValue={sp.desde ?? firstOfMonth.toISOString().slice(0, 10)} /></label>
        <label className="text-xs text-muted">Hasta<input className="input w-40" type="date" name="hasta" defaultValue={sp.hasta} /></label>
        <select className="input w-36" name="tipo" defaultValue={sp.tipo ?? ""}><option value="">Todos</option><option value="INGRESO">Ingresos</option><option value="EGRESO">Egresos</option></select>
        <select className="input w-52" name="cat" defaultValue={sp.cat ?? ""}><option value="">Toda categoría</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input w-44" name="cuenta" defaultValue={sp.cuenta ?? ""}><option value="">Toda cuenta</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select className="input w-44" name="area" defaultValue={sp.area ?? ""}><option value="">Toda área</option>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <input className="input w-48" name="q" placeholder="Concepto" defaultValue={sp.q} maxLength={200} />
        <button className="btn btn-ghost">Filtrar</button>
        <Link href="/admin/caja" className="btn btn-ghost">Limpiar</Link>
        <span className="ml-auto text-sm text-muted">{count} {count === 1 ? "movimiento" : "movimientos"}</span>
      </form>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Área</th><th>Cuenta</th><th className="text-right">Monto</th><th></th></tr></thead>
          <tbody>
            {rows.map((m) => {
              const out = m.direction === "EGRESO";
              return (
                <tr key={m.id} className={m.voidedAt ? "opacity-50 line-through" : ""}>
                  <td className="whitespace-nowrap">{displayDay(m.date)}</td>
                  <td>
                    {m.payment ? <Link className="link" href={`/admin/reservas/${m.payment.bookingId}`}>{m.concept}</Link> : m.concept}
                    {m.member && <span className="text-xs text-muted"> · socio #{m.member.number}</span>}
                    {m.paymentId && <span className="badge ml-1">automático</span>}
                    {m.receiptFileId && <a className="link text-xs ml-1" href={`/api/files/${m.receiptFileId}`}>comprobante</a>}
                    {m.voidedAt && <div className="text-xs text-danger no-underline">Anulado: {m.voidReason}</div>}
                  </td>
                  <td className="text-xs">{m.category.name}</td>
                  <td className="text-xs">{m.activity ? <span className="badge" style={{ background: `${m.activity.color}1a`, color: m.activity.color }}>{m.activity.name}</span> : "—"}</td>
                  <td className="text-xs">{m.account.name}</td>
                  <td className="text-right whitespace-nowrap font-medium">
                    <Money v={Number(m.amount)} sign={out ? "-" : "+"} />
                    {m.approval === "PENDIENTE" && <div className="text-[11px] text-accent no-underline">A aprobar por comisión</div>}
                    {m.approval === "APROBADA" && <div className="text-[11px] text-ok no-underline">Aprobado por comisión</div>}
                    {m.approval === "RECHAZADA" && <div className="text-[11px] text-danger no-underline">Rechazado: {m.approvalNote}</div>}
                  </td>
                  <td>{canApprove && m.approval === "PENDIENTE" && !m.voidedAt && (
                    <div className="flex flex-wrap gap-1 items-end">
                      <ActionForm action={decideApproval.bind(null, m.id, true)} submit="Aprobar" submitClass="btn btn-sm" className="inline-flex gap-1 items-end">
                        <input className="input w-28" name="note" placeholder="Acta" maxLength={1500} />
                      </ActionForm>
                      <ActionForm action={decideApproval.bind(null, m.id, false)} submit="Rechazar" submitClass="btn btn-danger btn-sm" confirm="¿Rechazar el gasto?" className="inline-flex gap-1 items-end">
                        <input className="input w-28" name="note" placeholder="Motivo" maxLength={1500} />
                      </ActionForm>
                    </div>
                  )}
                  {manage && !m.voidedAt && m.approval !== "PENDIENTE" && (
                    <ActionForm action={voidMovement.bind(null, m.id)} submit="Anular" submitClass="btn btn-danger btn-sm" confirm="¿Anular el movimiento? Queda registrado, no se borra." className="flex gap-1 items-end">
                      <input className="input w-36" name="reason" placeholder="Motivo" maxLength={1500} />
                    </ActionForm>
                  )}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={7} className="text-muted">No hay movimientos en ese período.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        {p > 1 && <Link className="btn btn-ghost btn-sm" href={qs({ page: p - 1 })}>← Anterior</Link>}
        <span className="text-xs text-muted">Página {p} de {Math.max(1, Math.ceil(count / PAGE))}</span>
        {p * PAGE < count && <Link className="btn btn-ghost btn-sm" href={qs({ page: p + 1 })}>Siguiente →</Link>}
      </div>
    </div>
  );
}
