import type { InventoryItem } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveItem } from "@/server/inventory";

export const CATEGORIES = ["Equipamiento", "Seguridad", "Mobiliario", "Herramientas", "Parrillas y fogones", "Embarcaciones", "Consumibles", "Indumentaria", "Otro"];
export const CONDITIONS = ["NUEVO", "BUENO", "REGULAR", "A_REPARAR", "BAJA"];

export function ItemForm({ it, activities, readOnly, defaultActivity }: { it?: InventoryItem; activities: { id: string; name: string }[]; readOnly?: boolean; defaultActivity?: string }) {
  return (
    <ActionForm action={saveItem.bind(null, it?.id ?? null)} submit={readOnly ? null : "Guardar"} className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <fieldset disabled={readOnly} className="contents">
        <Field label="Área"><select className="input" name="activityId" defaultValue={it?.activityId ?? defaultActivity}>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Nombre" className="lg:col-span-2"><input className="input" name="name" defaultValue={it?.name} required placeholder="ej. Esquí 150 cm / Parrilla 7 / Kayak doble" maxLength={200} /></Field>
        <Field label="Categoría"><select className="input" name="category" defaultValue={it?.category ?? "Equipamiento"}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Código / etiqueta"><input className="input" name="code" defaultValue={it?.code ?? ""} maxLength={200} /></Field>
        <Field label="Nº de serie"><input className="input" name="serialNumber" defaultValue={it?.serialNumber ?? ""} maxLength={200} /></Field>
        <Field label="Unidad"><input className="input" name="unit" defaultValue={it?.unit ?? "unidad"} maxLength={200} /></Field>
        {!it && <Field label="Cantidad inicial"><input className="input" type="number" name="initialQuantity" min={0} defaultValue={1} /></Field>}
        <Field label="Alerta stock mínimo"><input className="input" type="number" name="minQuantity" defaultValue={it?.minQuantity ?? ""} /></Field>
        <Field label="Ubicación"><input className="input" name="location" defaultValue={it?.location ?? ""} placeholder="Depósito, refugio, muelle…" maxLength={200} /></Field>
        <Field label="Estado"><select className="input" name="condition" defaultValue={it?.condition ?? "BUENO"}>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Valor unitario ($)"><input className="input" type="number" step="0.01" name="unitValue" defaultValue={it?.unitValue ? String(it.unitValue) : ""} /></Field>
        <Field label="Notas" className="sm:col-span-2 lg:col-span-3"><input className="input" name="notes" defaultValue={it?.notes ?? ""} maxLength={1500} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="loanable" defaultChecked={it?.loanable ?? false} /> Se presta</label>
      </fieldset>
    </ActionForm>
  );
}
