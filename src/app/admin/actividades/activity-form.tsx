import type { Activity } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveActivity } from "@/server/activities";

export function ActivityForm({ a }: { a?: Activity }) {
  return (
    <ActionForm action={saveActivity.bind(null, a?.id ?? null)} className="card grid sm:grid-cols-2 gap-4">
      {!a && <Field label="Identificador (slug)"><input className="input" name="slug" required pattern="[a-z0-9\-]+" placeholder="ej. esqui" maxLength={200} /></Field>}
      <Field label="Nombre"><input className="input" name="name" defaultValue={a?.name} required maxLength={200} /></Field>
      <Field label="Color"><input className="input h-10" type="color" name="color" defaultValue={a?.color ?? "#2f4fa8"} /></Field>
      <Field label="Descripción" className="sm:col-span-2"><textarea className="input" name="description" rows={2} defaultValue={a?.description ?? ""} maxLength={1500} /></Field>
      <Field label="Niveles / certificaciones de profesores (uno por línea)">
        <textarea className="input font-mono" name="staffLevels" rows={5} defaultValue={a?.staffLevels.join("\n")} maxLength={1500} />
      </Field>
      <Field label="Niveles de alumnos (uno por línea)">
        <textarea className="input font-mono" name="studentLevels" rows={5} defaultValue={a?.studentLevels.join("\n")} maxLength={1500} />
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={a?.active ?? true} /> Activa</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tracksAttendance" defaultChecked={a?.tracksAttendance ?? true} /> Lleva asistencia (presentes)</label>
    </ActionForm>
  );
}
