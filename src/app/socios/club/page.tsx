import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

/* eslint-disable @next/next/no-img-element -- imágenes privadas servidas por URL firmada */
export default async function ClubPage() {
  await requireUser();
  const [info, photos] = await Promise.all([
    db.clubInfo.findUnique({ where: { id: "club" } }),
    db.clubPhoto.findMany({ where: { active: true }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
  ]);
  if (!info) return <p className="card">Todavía no se cargaron los datos del club.</p>;
  const maps = info.lat != null && info.lng != null ? `${info.lat},${info.lng}` : null;

  return (
    <div className="space-y-5">
      <div className="card">
        <h1 className="h1">{info.name}</h1>
        {info.motto && <p className="text-sm text-accent font-medium mt-1">{info.motto}</p>}
        {info.foundedYear && <p className="text-xs text-muted">Desde {info.foundedYear}</p>}
        {info.about && <p className="text-sm mt-3 whitespace-pre-line">{info.about}</p>}
      </div>

      {info.statuteFileId && (
        <div className="card flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <h2 className="h2">Estatuto del club</h2>
            <p className="text-sm text-muted">El estatuto vigente, a disposición de todos los socios.</p>
          </div>
          <a className="btn" href={`/api/files/${info.statuteFileId}`}>Descargar estatuto (PDF)</a>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card space-y-2 text-sm">
          <h2 className="h2">Contacto</h2>
          {info.address && <p>📍 {info.address}</p>}
          {info.officeHours && (
            <div>
              <div className="font-medium mt-2">Horarios de secretaría</div>
              <p className="whitespace-pre-line text-muted">{info.officeHours}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            {info.phone && <a className="link" href={`tel:${info.phone.replace(/[^\d+]/g, "")}`}>📞 {info.phone}</a>}
            {info.whatsapp && <a className="link" href={`https://wa.me/${info.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
            {info.email && <a className="link" href={`mailto:${info.email}`}>✉️ {info.email}</a>}
          </div>
          <div className="flex flex-wrap gap-3">
            {info.instagram && <a className="link" href={info.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
            {info.facebook && <a className="link" href={info.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}
            {info.website && <a className="link" href={info.website} target="_blank" rel="noopener noreferrer">Sitio web</a>}
          </div>
          {maps && <a className="btn btn-ghost btn-sm mt-2" href={`https://www.google.com/maps/dir/?api=1&destination=${maps}`} target="_blank" rel="noopener noreferrer">Cómo llegar</a>}
        </div>

        <div className="card space-y-2 text-sm">
          <h2 className="h2">Atajos</h2>
          <Link className="link block" href="/socios/reservas/nueva">Reservar un refugio</Link>
          <Link className="link block" href="/socios/barlovento">Parcela o cancha en Barlovento</Link>
          <Link className="link block" href="/socios/rampa">Turno de rampa</Link>
          <Link className="link block" href="/socios/reservas">Mis reservas</Link>
        </div>
      </div>

      {photos.length > 0 && (
        <div className="card">
          <h2 className="h2 mb-3">Nuestra historia</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((p) => (
              <figure key={p.id} className="space-y-1">
                <img src={`/api/files/${p.fileId}`} alt={p.title} className="w-full h-44 object-cover rounded-lg border border-border" loading="lazy" />
                <figcaption className="text-xs">
                  <span className="font-medium">{p.title}</span>{p.year && <span className="text-muted"> · {p.year}</span>}
                  {p.caption && <div className="text-muted">{p.caption}</div>}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
