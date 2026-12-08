import type { Member, MemberStatus } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveMember } from "@/server/members";
import { fmtDay } from "@/lib/dates";

export const STATUS_BADGE: Record<MemberStatus, string> = { ACTIVO: "badge-ok", MOROSO: "badge-accent", SUSPENDIDO: "badge-danger", BAJA: "" };
export const CATEGORIES = ["Activo", "Cadete", "Menor", "Familiar", "Vitalicio", "Honorario", "No socio"];

export function MemberForm({ m, holderNumber, nextNumber, readOnly }: { m?: Member; holderNumber?: number; nextNumber?: number; readOnly?: boolean }) {
  return (
    <ActionForm action={saveMember.bind(null, m?.id ?? null)} submit={readOnly ? null : "Guardar"} className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <fieldset disabled={readOnly} className="contents">
        <Field label="Nº de socio"><input className="input" type="number" name="number" defaultValue={m?.number ?? nextNumber} required /></Field>
        <Field label="Nombre"><input className="input" name="firstName" defaultValue={m?.firstName} required maxLength={200} /></Field>
        <Field label="Apellido"><input className="input" name="lastName" defaultValue={m?.lastName} required maxLength={200} /></Field>
        <Field label="DNI"><input className="input" name="dni" defaultValue={m?.dni} required inputMode="numeric" maxLength={200} /></Field>
        <Field label="Email"><input className="input" type="email" name="email" defaultValue={m?.email ?? ""} maxLength={500} /></Field>
        <Field label="Teléfono"><input className="input" name="phone" defaultValue={m?.phone ?? ""} maxLength={200} /></Field>
        <Field label="Fecha de nacimiento"><input className="input" type="date" name="birthDate" defaultValue={m?.birthDate ? fmtDay(m.birthDate) : ""} /></Field>
        <Field label="Categoría">
          <select className="input" name="category" defaultValue={m?.category ?? "Activo"}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Estado">
          <select className="input" name="status" defaultValue={m?.status ?? "ACTIVO"}>{["ACTIVO", "MOROSO", "SUSPENDIDO", "BAJA"].map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Nº socio titular (si es adherente)"><input className="input" type="number" name="holderNumber" defaultValue={holderNumber ?? ""} /></Field>
        <Field label="Notas" className="sm:col-span-2"><textarea className="input" name="notes" rows={2} defaultValue={m?.notes ?? ""} maxLength={1500} /></Field>
      </fieldset>
    </ActionForm>
  );
}
