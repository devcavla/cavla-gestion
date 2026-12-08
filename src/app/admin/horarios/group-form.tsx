import type { Activity, ActivityGroup } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveGroup } from "@/server/schedules";
import { fmtDay } from "@/lib/dates";

export function GroupForm({ g, activities, readOnly }: { g?: ActivityGroup; activities: Activity[]; readOnly?: boolean }) {
  const levels = [...new Set(activities.flatMap((a) => a.studentLevels))];
  return (
    <ActionForm action={saveGroup.bind(null, g?.id ?? null)} submit={readOnly ? null : "Guardar"} className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <fieldset disabled={readOnly} className="contents">
        <Field label="Área">
          <select className="input" name="activityId" defaultValue={g?.activityId}>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
        <Field label="Nombre del grupo" className="lg:col-span-2"><input className="input" name="name" defaultValue={g?.name} required placeholder="ej. Ski Infantil Intermedio" maxLength={200} /></Field>
        <Field label="Nivel">
          <select className="input" name="level" defaultValue={g?.level ?? ""}><option value="">—</option>{levels.map((l) => <option key={l}>{l}</option>)}</select>
        </Field>
        <Field label="Edad mín."><input className="input" type="number" name="ageMin" defaultValue={g?.ageMin ?? ""} /></Field>
        <Field label="Edad máx."><input className="input" type="number" name="ageMax" defaultValue={g?.ageMax ?? ""} /></Field>
        <Field label="Cupo"><input className="input" type="number" name="capacity" defaultValue={g?.capacity ?? ""} /></Field>
        <Field label="Temporada"><input className="input" name="season" defaultValue={g?.season ?? ""} placeholder="Invierno 2026" maxLength={200} /></Field>
        <Field label="Desde"><input className="input" type="date" name="startDate" defaultValue={g?.startDate ? fmtDay(g.startDate) : ""} /></Field>
        <Field label="Hasta"><input className="input" type="date" name="endDate" defaultValue={g?.endDate ? fmtDay(g.endDate) : ""} /></Field>
        <Field label="Link de inscripción (formulario externo)" className="lg:col-span-2"><input className="input" name="enrollmentUrl" defaultValue={g?.enrollmentUrl ?? ""} placeholder="https://forms.gle/…" maxLength={500} /></Field>
        <Field label="Inscripción abre el"><input className="input" type="date" name="enrollFrom" defaultValue={g?.enrollFrom ? fmtDay(g.enrollFrom) : ""} /></Field>
        <Field label="Inscripción cierra el"><input className="input" type="date" name="enrollTo" defaultValue={g?.enrollTo ? fmtDay(g.enrollTo) : ""} /></Field>
        <Field label="Aclaración para el socio (la ve en el portal)" className="sm:col-span-2 lg:col-span-4"><input className="input" name="enrollNote" defaultValue={g?.enrollNote ?? ""} placeholder="ej. incluye transporte; el pase de medios va aparte" maxLength={1500} /></Field>
        <Field label="Descripción (qué incluye, requisitos, aclaraciones)" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="description" rows={2} defaultValue={g?.description ?? ""} maxLength={1500} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="membersOnly" defaultChecked={g?.membersOnly ?? false} /> Sólo socios</label>
        <label className="flex items-center gap-2 text-sm" title="Si está tildado, el socio puede anotarse solo desde su portal y queda pendiente de confirmación"><input type="checkbox" name="selfEnroll" defaultChecked={g?.selfEnroll ?? false} /> Inscripción desde el portal</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={g?.active ?? true} /> Activo</label>
      </fieldset>
    </ActionForm>
  );
}
