import type { Staff } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveStaff } from "@/server/staff";
import { fmtDay } from "@/lib/dates";

export function StaffForm({ s, readOnly, activities, areaRequired }: { s?: Staff; readOnly?: boolean; activities?: { id: string; name: string }[]; areaRequired?: boolean }) {
  return (
    <ActionForm action={saveStaff.bind(null, s?.id ?? null)} submit={readOnly ? null : "Guardar"} className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <fieldset disabled={readOnly} className="contents">
        {activities && (
          <Field label={areaRequired ? "Área" : "Área (opcional)"}>
            <select className="input" name="activityId" required={areaRequired} defaultValue="">
              {!areaRequired && <option value="">—</option>}
              {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Nombre"><input className="input" name="firstName" defaultValue={s?.firstName} required maxLength={200} /></Field>
        <Field label="Apellido"><input className="input" name="lastName" defaultValue={s?.lastName} required maxLength={200} /></Field>
        <Field label="DNI"><input className="input" name="dni" defaultValue={s?.dni ?? ""} maxLength={200} /></Field>
        <Field label="Email"><input className="input" type="email" name="email" defaultValue={s?.email ?? ""} maxLength={500} /></Field>
        <Field label="Teléfono"><input className="input" name="phone" defaultValue={s?.phone ?? ""} maxLength={200} /></Field>
        <Field label="Fecha de nacimiento"><input className="input" type="date" name="birthDate" defaultValue={s?.birthDate ? fmtDay(s.birthDate) : ""} /></Field>
        <Field label="Domicilio"><input className="input" name="address" defaultValue={s?.address ?? ""} maxLength={500} /></Field>
        <Field label="Contacto de emergencia" className="lg:col-span-2"><input className="input" name="emergencyContact" defaultValue={s?.emergencyContact ?? ""} maxLength={200} /></Field>
        <Field label="Notas" className="sm:col-span-2 lg:col-span-3"><textarea className="input" name="notes" rows={2} defaultValue={s?.notes ?? ""} maxLength={1500} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> Activo</label>
      </fieldset>
    </ActionForm>
  );
}
