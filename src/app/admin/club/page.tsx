import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveClubInfo, uploadStatute, uploadCover, addPhoto, savePhoto, deletePhoto } from "@/server/club";
import { saveBrioInfo } from "@/server/community";

/* eslint-disable @next/next/no-img-element -- imágenes privadas servidas por URL firmada */
export default async function AdminClub() {
  await requirePermission("club.manage");
  const [info, photos] = await Promise.all([
    db.clubInfo.findUnique({ where: { id: "club" } }),
    db.clubPhoto.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">El club</h1>
        <p className="text-sm text-muted mt-1">Lo que los socios ven en su portal: contacto, horarios, estatuto e historia.</p>
      </div>

      <ActionForm action={saveClubInfo} className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Field label="Nombre"><input className="input" name="name" defaultValue={info?.name ?? "Club Andino Villa La Angostura"} required maxLength={200} /></Field>
        <Field label="Sigla"><input className="input" name="shortName" defaultValue={info?.shortName ?? "CAVLA"} required maxLength={200} /></Field>
        <Field label="Año de fundación"><input className="input" type="number" name="foundedYear" defaultValue={info?.foundedYear ?? ""} /></Field>
        <Field label="Lema" className="sm:col-span-2"><input className="input" name="motto" defaultValue={info?.motto ?? ""} maxLength={200} /></Field>
        <Field label="Dirección" className="sm:col-span-2"><input className="input" name="address" defaultValue={info?.address ?? ""} maxLength={500} /></Field>
        <Field label="Latitud"><input className="input font-mono" name="lat" defaultValue={info?.lat ?? ""} maxLength={200} /></Field>
        <Field label="Longitud"><input className="input font-mono" name="lng" defaultValue={info?.lng ?? ""} maxLength={200} /></Field>
        <Field label="Teléfono"><input className="input" name="phone" defaultValue={info?.phone ?? ""} maxLength={200} /></Field>
        <Field label="WhatsApp"><input className="input" name="whatsapp" defaultValue={info?.whatsapp ?? ""} maxLength={500} /></Field>
        <Field label="Email"><input className="input" type="email" name="email" defaultValue={info?.email ?? ""} maxLength={500} /></Field>
        <Field label="Instagram"><input className="input" name="instagram" defaultValue={info?.instagram ?? ""} maxLength={500} /></Field>
        <Field label="Facebook"><input className="input" name="facebook" defaultValue={info?.facebook ?? ""} maxLength={500} /></Field>
        <Field label="Sitio web"><input className="input" name="website" defaultValue={info?.website ?? ""} maxLength={500} /></Field>
        <Field label="Horarios de secretaría (uno por línea)" className="sm:col-span-2 lg:col-span-3"><textarea className="input" name="officeHours" rows={3} defaultValue={info?.officeHours ?? ""} maxLength={1500} /></Field>
        <Field label="Reseña / historia" className="sm:col-span-2 lg:col-span-3"><textarea className="input" name="about" rows={5} defaultValue={info?.about ?? ""} maxLength={1500} /></Field>
      </ActionForm>

      <ActionForm action={uploadCover} submit="Subir portada" className="card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-52">
          <h2 className="h2">Foto de portada</h2>
          <p className="text-xs text-muted">Es la imagen grande que ve el socio al entrar a su portal. Si no cargás ninguna, se usa la primera foto histórica.</p>
          {info?.coverFileId && <img src={`/api/files/${info.coverFileId}`} alt="Portada" className="mt-2 h-24 rounded-lg object-cover" />}
        </div>
        <input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" required />
      </ActionForm>

      <ActionForm action={saveBrioInfo} className="card grid sm:grid-cols-3 gap-3">
        <div className="sm:col-span-3">
          <h2 className="h2">Cuotas y pagos (sistema Brio)</h2>
          <p className="text-xs text-muted">Este sistema no gestiona dinero de socios: sólo enlaza a Brio y explica de dónde sale la información.</p>
        </div>
        <Field label="Enlace a Brio"><input className="input" name="brioUrl" defaultValue={info?.brioUrl ?? ""} placeholder="https://cavla.brio.club" maxLength={500} /></Field>
        <Field label="Aclaración para el socio" className="sm:col-span-2"><input className="input" name="brioNote" defaultValue={info?.brioNote ?? ""} maxLength={1500} /></Field>
      </ActionForm>

      <ActionForm action={uploadStatute} submit="Subir estatuto" className="card flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-52">
          <h2 className="h2">Estatuto</h2>
          <p className="text-xs text-muted">PDF. Al subir uno nuevo, el anterior queda archivado (no se borra).</p>
          {info?.statuteFileId && <a className="link text-sm" href={`/api/files/${info.statuteFileId}`}>Ver el estatuto vigente</a>}
        </div>
        <input className="text-sm" type="file" name="file" accept="application/pdf" required />
      </ActionForm>

      <section className="space-y-3">
        <h2 className="h2">Fotos institucionales e históricas</h2>
        <ActionForm action={addPhoto} submit="Agregar foto" resetOnOk className="card grid sm:grid-cols-4 gap-3 items-end">
          <Field label="Imagen"><input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" required /></Field>
          <Field label="Título"><input className="input" name="title" required placeholder="ej. Primera sede" maxLength={200} /></Field>
          <Field label="Año"><input className="input" type="number" name="year" placeholder="1974" /></Field>
          <Field label="Epígrafe"><input className="input" name="caption" maxLength={1500} /></Field>
        </ActionForm>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {photos.map((p) => (
            <div key={p.id} className="card space-y-2">
              <img src={`/api/files/${p.fileId}`} alt={p.title} className="w-full h-40 object-cover rounded-lg border border-border" />
              <ActionForm action={savePhoto.bind(null, p.id)} submit="Guardar" submitClass="btn btn-ghost btn-sm" className="space-y-2">
                <input className="input" name="title" defaultValue={p.title} required maxLength={200} />
                <div className="grid grid-cols-2 gap-2">
                  <input className="input" type="number" name="year" defaultValue={p.year ?? ""} placeholder="Año" />
                  <input className="input" type="number" name="order" defaultValue={p.order} placeholder="Orden" />
                </div>
                <input className="input" name="caption" defaultValue={p.caption ?? ""} placeholder="Epígrafe" maxLength={1500} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={p.active} /> Visible para los socios</label>
              </ActionForm>
              <ActionForm action={deletePhoto.bind(null, p.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${p.title}"? Se borra la imagen.`} />
            </div>
          ))}
          {photos.length === 0 && <p className="text-sm text-muted">Todavía no hay fotos cargadas.</p>}
        </div>
      </section>
    </div>
  );
}
