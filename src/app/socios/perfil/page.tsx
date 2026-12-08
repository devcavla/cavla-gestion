import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { PasswordForm } from "@/components/password-form";
import { updateMyProfile } from "@/server/members";
import { displayDay, age } from "@/lib/dates";

/* eslint-disable @next/next/no-img-element -- foto servida por nuestra API */
export default async function Perfil() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const m = await db.member.findUniqueOrThrow({
    where: { id: u.memberId },
    include: { holder: { select: { number: true, firstName: true, lastName: true } }, family: { select: { id: true, number: true, firstName: true, lastName: true, birthDate: true } } },
  });

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center gap-4">
        {m.photoFileId
          ? <img src={`/api/files/${m.photoFileId}`} alt="" className="w-20 h-20 rounded-full object-cover border border-border" />
          : <span className="w-20 h-20 rounded-full bg-brand-50 text-brand grid place-items-center text-2xl font-semibold">{m.firstName[0]}{m.lastName[0]}</span>}
        <div className="flex-1 min-w-52">
          <h1 className="h1">{m.firstName} {m.lastName}</h1>
          <p className="text-sm text-muted mt-1">
            Socio nº {m.number} · {m.category} · <span className={`badge ${m.status === "ACTIVO" ? "badge-ok" : "badge-danger"}`}>{m.status}</span>
          </p>
        </div>
        <Link href="/socios/credencial" className="btn btn-ghost btn-sm">Ver mi credencial</Link>
      </div>

      <section className="card space-y-3">
        <div>
          <h2 className="h2">Mis datos</h2>
          <p className="text-sm text-muted mt-1">Podés corregir tu contacto. El nombre, el DNI y la categoría los maneja secretaría.</p>
        </div>
        <dl className="grid sm:grid-cols-3 gap-3 text-sm">
          <div><dt className="label">DNI</dt><dd>{m.dni}</dd></div>
          <div><dt className="label">Fecha de nacimiento</dt><dd>{m.birthDate ? `${displayDay(m.birthDate)} · ${age(m.birthDate)} años` : "—"}</dd></div>
          <div><dt className="label">Socio desde</dt><dd>{displayDay(m.createdAt)}</dd></div>
        </dl>
        <ActionForm action={updateMyProfile} submit="Guardar" className="grid sm:grid-cols-2 gap-3 border-t border-border pt-3">
          <Field label="Email"><input className="input" type="email" name="email" defaultValue={m.email ?? ""} maxLength={500} /></Field>
          <Field label="Teléfono"><input className="input" name="phone" defaultValue={m.phone ?? ""} maxLength={200} /></Field>
          <Field label="Contacto de emergencia"><input className="input" name="emergencyContact" defaultValue={m.emergencyContact ?? ""} placeholder="Nombre y teléfono" maxLength={200} /></Field>
          <Field label="Obra social, alergias, medicación"><input className="input" name="healthNotes" defaultValue={m.healthNotes ?? ""} maxLength={200} /></Field>
        </ActionForm>
      </section>

      {(m.holder || m.family.length > 0) && (
        <section className="card space-y-2">
          <h2 className="h2">Mi grupo familiar</h2>
          <p className="text-sm text-muted">A estas personas las podés anotar en las actividades del club.</p>
          <ul className="divide-y divide-border text-sm">
            {m.holder && (
              <li className="py-2 flex flex-wrap items-center gap-2">
                <span className="flex-1">{m.holder.firstName} {m.holder.lastName}</span>
                <span className="badge">Titular</span>
                <span className="text-xs text-muted">nº {m.holder.number}</span>
              </li>
            )}
            {m.family.map((f) => (
              <li key={f.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className="flex-1">{f.firstName} {f.lastName}</span>
                {f.birthDate && <span className="text-xs text-muted">{age(f.birthDate)} años</span>}
                <span className="text-xs text-muted">nº {f.number}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">¿Falta alguien o hay un dato mal? Escribile a secretaría.</p>
        </section>
      )}

      <PasswordForm />
    </div>
  );
}
