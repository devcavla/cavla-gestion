import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveAccount, saveCategory } from "@/server/cash";
import { accountBalances } from "@/lib/cash";
import { money } from "@/lib/dates";
import { CajaTabs } from "../tabs";

const KINDS = [["EFECTIVO", "Efectivo"], ["BANCO", "Banco"], ["MERCADOPAGO", "Mercado Pago"], ["OTRO", "Otro"]] as const;

export default async function Cuentas() {
  const u = await requirePermission("finance.manage");
  if (scopedActivityIds(u)) notFound(); // las cuentas son del club, no de un área
  const [balances, categories] = await Promise.all([
    accountBalances(),
    db.cashCategory.findMany({ orderBy: [{ direction: "asc" }, { order: "asc" }] }),
  ]);
  return (
    <div className="space-y-5">
      <h1 className="h1">Cuentas y categorías</h1>
      <CajaTabs u={u} active="/admin/caja/cuentas" />

      <section className="space-y-3">
        <h2 className="h2">Cuentas</h2>
        <p className="text-sm text-muted">Dónde está la plata. El medio de pago de cada cobro define en qué cuenta entra: efectivo, transferencia al banco, Mercado Pago.</p>
        {balances.map((a) => (
          <ActionForm key={a.id} action={saveAccount.bind(null, a.id)} submit="Guardar" submitClass="btn btn-ghost btn-sm" className="card flex flex-wrap items-end gap-3">
            <Field label="Nombre"><input className="input w-56" name="name" defaultValue={a.name} required maxLength={200} /></Field>
            <Field label="Tipo"><select className="input w-40" name="kind" defaultValue={a.kind}>{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Saldo inicial"><input className="input w-36" type="number" step="0.01" name="initial" defaultValue={String(a.initial)} /></Field>
            <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" name="active" defaultChecked={a.active} /> Activa</label>
            <span className="ml-auto text-sm">Saldo actual: <b className={a.balance < 0 ? "text-danger" : ""}>{money(a.balance)}</b></span>
          </ActionForm>
        ))}
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Nueva cuenta</summary>
          <ActionForm action={saveAccount.bind(null, null)} submit="Crear" resetOnOk className="flex flex-wrap items-end gap-3 mt-4">
            <Field label="Nombre"><input className="input w-56" name="name" required maxLength={200} /></Field>
            <Field label="Tipo"><select className="input w-40" name="kind">{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Saldo inicial"><input className="input w-36" type="number" step="0.01" name="initial" defaultValue={0} /></Field>
            <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" name="active" defaultChecked /> Activa</label>
          </ActionForm>
        </details>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Categorías</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {(["INGRESO", "EGRESO"] as const).map((dir) => (
            <div key={dir} className="card space-y-2">
              <h3 className="font-semibold">{dir === "INGRESO" ? "Ingresos" : "Egresos"}</h3>
              {categories.filter((c) => c.direction === dir).map((c) => (
                <ActionForm key={c.id} action={saveCategory.bind(null, c.id)} submit="✓" submitClass="btn btn-ghost btn-sm" className="flex items-end gap-2">
                  <input className="input flex-1" name="name" defaultValue={c.name} required maxLength={200} />
                  <label className="flex items-center gap-1 text-xs pb-2"><input type="checkbox" name="active" defaultChecked={c.active} /> activa</label>
                </ActionForm>
              ))}
              <ActionForm action={saveCategory.bind(null, null)} submit="Agregar" submitClass="btn btn-ghost btn-sm" resetOnOk className="flex items-end gap-2 border-t border-border pt-2">
                <input type="hidden" name="direction" value={dir} />
                <input className="input flex-1" name="name" placeholder="Nueva categoría" required maxLength={200} />
                <input type="hidden" name="active" value="on" />
              </ActionForm>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
