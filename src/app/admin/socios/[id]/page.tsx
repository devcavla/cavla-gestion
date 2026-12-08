/* eslint-disable @next/next/no-img-element -- imagen servida por URL firmada */
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { MemberForm, STATUS_BADGE } from "../member-form";
import { Files } from "@/components/files";
import { ActionForm } from "@/components/action-form";
import { uploadMemberPhoto, deleteMemberPhoto } from "@/server/members";

export default async function MemberDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("members.read");
  const m = await db.member.findUnique({
    where: { id: (await params).id },
    include: {
      holder: true,
      family: { orderBy: { firstName: "asc" } },
      enrollments: { include: { group: { include: { activity: true } } } },
      user: { select: { email: true, active: true } },
    },
  });
  if (!m) notFound();
  const canEdit = hasPerm(u, "members.manage");
  return (
    <div className="space-y-6">
      <Link href="/admin/socios" className="link text-sm">← Socios</Link>
      <div className="flex items-center gap-3">
        {m.photoFileId
          ? <img src={`/api/files/${m.photoFileId}`} alt={`${m.firstName} ${m.lastName}`} className="w-16 h-16 rounded-full object-cover border border-border" />
          : <span className="w-16 h-16 rounded-full bg-brand-50 text-brand grid place-items-center text-xl font-semibold">{m.firstName[0]}{m.lastName[0]}</span>}
        <h1 className="h1">#{m.number} · {m.firstName} {m.lastName}</h1>
        <span className={`badge ${STATUS_BADGE[m.status]}`}>{m.status}</span>
      </div>
      <MemberForm m={m} holderNumber={m.holder?.number} readOnly={!canEdit} />
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card">
          <h2 className="h2 mb-2">Grupo familiar</h2>
          {m.holder && <p className="text-sm">Adherente de <Link className="link" href={`/admin/socios/${m.holder.id}`}>{m.holder.firstName} {m.holder.lastName}</Link></p>}
          <ul className="text-sm space-y-1">
            {m.family.map((f) => <li key={f.id}><Link className="link" href={`/admin/socios/${f.id}`}>#{f.number} {f.firstName} {f.lastName}</Link> <span className="text-muted">({f.category})</span></li>)}
          </ul>
          {!m.holder && m.family.length === 0 && <p className="text-sm text-muted">Sin adherentes.</p>}
        </div>
        <div className="card">
          <h2 className="h2 mb-2">Actividades</h2>
          {m.enrollments.length === 0 ? <p className="text-sm text-muted">No inscripto en grupos.</p> : (
            <ul className="text-sm space-y-1">{m.enrollments.map((e) => <li key={e.id}>{e.group.activity.name} · {e.group.name}</li>)}</ul>
          )}
        </div>
        <div className="card">
          <h2 className="h2 mb-2">Foto para la credencial</h2>
          <p className="text-sm text-muted">La ve el socio en su credencial digital, con el QR.</p>
          {canEdit ? (
            <>
              <ActionForm action={uploadMemberPhoto.bind(null, m.id)} submit={m.photoFileId ? "Reemplazar" : "Subir foto"} submitClass="btn btn-sm" className="mt-2">
                <input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" required />
              </ActionForm>
              {m.photoFileId && <ActionForm action={deleteMemberPhoto.bind(null, m.id)} submit="Quitar foto" submitClass="btn btn-danger btn-sm" confirm="¿Quitar la foto del socio?" className="mt-2" />}
            </>
          ) : <p className="text-sm text-muted mt-2">{m.photoFileId ? "Cargada." : "Sin foto."}</p>}
        </div>
        <div className="card">
          <h2 className="h2 mb-2">Acceso al portal</h2>
          {m.user ? <p className="text-sm">{m.user.email} {m.user.active ? <span className="badge badge-ok">activo</span> : <span className="badge badge-danger">inactivo</span>}</p>
            : <p className="text-sm text-muted">Sin usuario. Se crea desde Usuarios con rol Socio.</p>}
        </div>
      </div>
      {hasPerm(u, "members.files") && <Files entity="Member" entityId={m.id} canWrite={hasPerm(u, "files.upload")} categories={["Apto médico", "DNI", "Ficha de inscripción", "Autorización menor", "Otro"]} />}
    </div>
  );
}
