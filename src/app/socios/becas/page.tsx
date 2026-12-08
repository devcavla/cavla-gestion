import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { familyIds } from "@/lib/family";
import { publishedScholarships, scholarshipState, APPLICATION_STATUS } from "@/lib/scholarships";
import { applyScholarship, cancelMyApplication } from "@/server/scholarships";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { arDay } from "@/lib/booking/rules";
import { age, displayDay } from "@/lib/dates";

export default async function Becas() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const myId = u.memberId;
  const ids = [...(await familyIds(myId))];

  const [becas, mias, family, grupos] = await Promise.all([
    publishedScholarships(),
    db.scholarshipApplication.findMany({
      where: { memberId: { in: ids } },
      include: { member: { select: { firstName: true, lastName: true } }, scholarship: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.member.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true, birthDate: true }, orderBy: { birthDate: "asc" } }),
    db.activityGroup.findMany({ where: { active: true }, select: { id: true, name: true, activity: { select: { name: true } } }, orderBy: [{ activity: { name: "asc" } }, { name: "asc" }] }),
  ]);
  const today = arDay(new Date());

  return (
    <div className="space-y-5">
      <div className="card bg-brand-50">
        <h1 className="h1">Becas del club</h1>
        <p className="text-sm text-muted mt-1">
          El CAVLA otorga becas para que nadie se quede afuera de una actividad por una dificultad económica.
          Acá está la política completa y, mientras la convocatoria esté abierta, podés presentar tu solicitud.
          Lo que contás lo lee únicamente la comisión.
        </p>
      </div>

      {mias.length > 0 && (
        <section className="card space-y-3">
          <h2 className="h2">Mis solicitudes</h2>
          <ul className="divide-y divide-border">
            {mias.map((a) => {
              const st = APPLICATION_STATUS[a.status];
              return (
                <li key={a.id} className="py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${st.cls}`}>{st.label}{a.percent ? ` · ${a.percent}%` : ""}</span>
                    <span className="font-medium">{a.member.firstName} {a.member.lastName}</span>
                    <span className="text-muted flex-1 min-w-40">{a.scholarship.title}</span>
                    <span className="text-xs text-muted">{displayDay(a.createdAt)}</span>
                    {(a.status === "PENDIENTE" || a.status === "EN_EVALUACION") && (
                      <ActionForm action={cancelMyApplication.bind(null, a.id)} submit="Cancelar" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar esta solicitud?" />
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5">{a.notes ?? st.help}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {becas.length === 0 && <p className="card text-sm text-muted">Todavía no hay convocatorias publicadas. Consultá en secretaría.</p>}

      {becas.map((b) => {
        const w = scholarshipState(b, today);
        const yaPresentada = mias.some((a) => a.scholarship.id === b.id && a.status !== "CANCELADA");
        return (
          <article key={b.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="h2 flex-1 min-w-44">{b.title}</h2>
              {b.activity && <span className="badge" style={{ background: `${b.activity.color}1a`, color: b.activity.color }}>{b.activity.name}</span>}
              {b.season && <span className="badge">{b.season}</span>}
              <span className={`badge ${w.open ? "badge-ok" : "badge-accent"}`}>{w.open ? "Abierta" : w.state === "PROXIMA" ? "Próximamente" : "Cerrada"}</span>
            </div>
            {b.summary && <p className="text-sm font-medium">{b.summary}</p>}
            <p className="text-sm text-accent font-medium">
              {w.label}
              {b.slots ? ` · ${b.slots} becas para todo el club${b._count.applications > 0 ? `, ${b._count.applications} ya otorgadas` : ""}` : ""}
            </p>

            <div className="rounded-lg bg-brand-50 p-3 text-sm whitespace-pre-line leading-relaxed">{b.policy}</div>

            {b.requirements.length > 0 && (
              <div className="text-sm">
                <p className="font-medium">Requisitos</p>
                <ul className="list-disc pl-5 text-muted">{b.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            )}

            {yaPresentada ? (
              <p className="text-sm text-muted">Ya presentaste una solicitud en esta convocatoria. La vas a ver arriba, en &ldquo;Mis solicitudes&rdquo;.</p>
            ) : w.open ? (
              <details>
                <summary className="cursor-pointer text-sm font-medium text-brand">Presentar una solicitud</summary>
                <ActionForm action={applyScholarship.bind(null, b.id)} submit="Presentar la solicitud" resetOnOk className="grid sm:grid-cols-2 gap-3 mt-3">
                  <Field label="¿Para quién es?">
                    <select className="input" name="memberId" defaultValue={myId}>
                      {family.map((f) => (
                        <option key={f.id} value={f.id}>{f.firstName} {f.lastName}{f.birthDate ? ` · ${age(f.birthDate)} años` : ""}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="¿Para qué actividad? (opcional)">
                    <select className="input" name="groupId" defaultValue="">
                      <option value="">— sin definir —</option>
                      {grupos.map((g) => <option key={g.id} value={g.id}>{g.activity.name} · {g.name}</option>)}
                    </select>
                  </Field>
                  <Field label="¿Por qué la pedís?" className="sm:col-span-2">
                    <textarea className="input" name="reason" rows={4} required minLength={20} placeholder="Contanos en unas líneas tu situación y por qué necesitás la beca." maxLength={1500} />
                  </Field>
                  <Field label="Situación del grupo familiar (opcional)" className="sm:col-span-2">
                    <textarea className="input" name="situation" rows={3} placeholder="Cuántos son, si hay otros hermanos en el club, lo que quieras agregar." maxLength={1500} />
                  </Field>
                </ActionForm>
              </details>
            ) : (
              <p className="text-sm text-muted">
                {w.state === "PROXIMA" ? "Cuando abra la convocatoria vas a poder presentar la solicitud desde acá." : "La convocatoria está cerrada. Si tenés una urgencia, escribile a secretaría."}
              </p>
            )}
          </article>
        );
      })}

      <p className="text-xs text-muted">
        ¿Dudas? Escribinos desde <Link href="/socios/club" className="link">El club</Link>.
      </p>
    </div>
  );
}
