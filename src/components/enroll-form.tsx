"use client";
import { useState } from "react";
import { ActionForm } from "./action-form";
import { Field } from "./field";

type State = { error?: string; ok?: string } | undefined;

export type FamilyMember = {
  id: string;
  firstName: string;
  lastName: string;
  number: number;
  /** ISO corto (aaaa-mm-dd) para poder calcular la edad en el navegador */
  birthDate: string | null;
  emergencyContact: string | null;
  healthNotes: string | null;
  /** Si ya está en este grupo, o en otro grupo de la misma actividad */
  taken: { group: string; status: "PENDIENTE" | "CONFIRMADA"; sameGroup: boolean } | null;
};

function age(iso: string) {
  const b = new Date(`${iso}T00:00:00Z`);
  const t = new Date();
  let a = t.getUTCFullYear() - b.getUTCFullYear();
  const m = t.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && t.getUTCDate() < b.getUTCDate())) a--;
  return a;
}

/**
 * Formulario de inscripción del portal. Al elegir a alguien del grupo familiar trae
 * sus datos de la ficha (edad, contacto de emergencia, salud) y avisa si ya está anotado.
 */
export function EnrollForm({ action, family, defaultId, ageMin, ageMax, rango }: {
  action: (s: State, fd: FormData) => Promise<State>;
  family: FamilyMember[];
  defaultId: string;
  ageMin: number | null;
  ageMax: number | null;
  rango: string | null;
}) {
  const [sel, setSel] = useState(defaultId);
  const p = family.find((f) => f.id === sel) ?? null;
  const edad = p?.birthDate ? age(p.birthDate) : null;
  const fueraDeRango = edad !== null && ((ageMin != null && edad < ageMin) || (ageMax != null && edad > ageMax));
  const faltaFecha = !!p && !p.birthDate && (ageMin != null || ageMax != null);
  const bloqueado = !!p?.taken;

  return (
    <ActionForm action={action} submit={bloqueado ? null : "Pedir el lugar"} resetOnOk className="grid sm:grid-cols-2 gap-3">
      <Field label={rango ? `¿Quién va? (el grupo es ${rango})` : "¿Quién va?"} className="sm:col-span-2">
        <select className="input" name="memberId" value={sel} onChange={(e) => setSel(e.target.value)}>
          {family.map((f) => (
            <option key={f.id} value={f.id} disabled={!!f.taken}>
              {f.firstName} {f.lastName}
              {f.birthDate ? ` · ${age(f.birthDate)} años` : ""}
              {f.taken ? (f.taken.sameGroup ? " · ya anotado acá" : ` · ya está en ${f.taken.group}`) : ""}
            </option>
          ))}
          <option value="">— otra persona de mi familia (completo los datos) —</option>
        </select>
      </Field>

      {/* Lo que el sistema ya sabe de la persona elegida */}
      {p && (
        <p className="sm:col-span-2 text-sm text-muted">
          Socio nº {p.number}
          {edad !== null ? ` · ${edad} años` : " · sin fecha de nacimiento"}
          {p.emergencyContact ? ` · emergencia: ${p.emergencyContact}` : ""}
          {p.healthNotes ? ` · ${p.healthNotes}` : ""}
        </p>
      )}
      {bloqueado && (
        <p className="sm:col-span-2 text-sm rounded-lg bg-accent-50 p-2">
          {p!.firstName} {p!.taken!.sameGroup
            ? `ya tiene el lugar pedido en este grupo (${p!.taken!.status === "CONFIRMADA" ? "inscripto" : "esperando confirmación"}).`
            : `ya está en ${p!.taken!.group}, de esta misma actividad. Para cambiarlo de grupo, hablá con secretaría.`}
        </p>
      )}
      {!bloqueado && fueraDeRango && (
        <p className="sm:col-span-2 text-sm text-danger">
          {p!.firstName} tiene {edad} años y el grupo es {rango}. Si es un caso especial, escribile a secretaría.
        </p>
      )}

      {!p && (
        <fieldset className="sm:col-span-2 grid sm:grid-cols-4 gap-3 rounded-lg bg-brand-50 p-3">
          <legend className="text-xs text-muted px-1">Datos de la persona nueva</legend>
          <Field label="Nombre"><input className="input" name="firstName" required maxLength={200} /></Field>
          <Field label="Apellido"><input className="input" name="lastName" required maxLength={200} /></Field>
          <Field label="DNI"><input className="input" name="dni" inputMode="numeric" required maxLength={200} /></Field>
          <Field label="Fecha de nacimiento"><input className="input" type="date" name="birthDate" max={new Date().toISOString().slice(0, 10)} required={ageMin != null || ageMax != null} /></Field>
        </fieldset>
      )}
      {faltaFecha && (
        <Field label={`Fecha de nacimiento de ${p!.firstName}`} className="sm:col-span-2">
          <input className="input" type="date" name="birthDate" max={new Date().toISOString().slice(0, 10)} required />
        </Field>
      )}

      {!bloqueado && (
        <>
          <Field label="Contacto de emergencia">
            <input key={`e-${sel}`} className="input" name="emergencyContact" defaultValue={p?.emergencyContact ?? ""} placeholder="Nombre y teléfono" required maxLength={200} />
          </Field>
          <Field label="Obra social, alergias, medicación">
            <input key={`s-${sel}`} className="input" name="healthNotes" defaultValue={p?.healthNotes ?? ""} maxLength={200} />
          </Field>
          <Field label="Algo que debamos saber" className="sm:col-span-2"><input className="input" name="note" placeholder="Opcional" maxLength={1500} /></Field>
        </>
      )}
    </ActionForm>
  );
}
