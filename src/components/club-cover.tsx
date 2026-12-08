import Image from "next/image";
import { db } from "@/lib/db";
import { CoverSlides } from "./cover-slides";

/* eslint-disable @next/next/no-img-element -- imagen servida por URL firmada */
/** Portada del portal del socio: las fotos elegidas para portada o, si no hay, el logo sobre el degradé institucional */
export async function ClubCover() {
  const [info, slides] = await Promise.all([
    db.clubInfo.findUnique({ where: { id: "club" }, select: { name: true, motto: true, foundedYear: true, coverFileId: true } }),
    db.clubPhoto.findMany({ where: { active: true, cover: true }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], take: 6, select: { fileId: true } }),
  ]);
  // La portada que cargó el club va primero; detrás, las fotos marcadas para portada
  let ids = [...new Set([...(info?.coverFileId ? [info.coverFileId] : []), ...slides.map((s) => s.fileId)])];
  if (ids.length === 0) {
    const photo = await db.clubPhoto.findFirst({ where: { active: true }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
    ids = photo ? [photo.fileId] : [];
  }
  const alt = info?.name ?? "CAVLA";

  return (
    <div className="relative rounded-xl overflow-hidden border border-border h-44 sm:h-56">
      {ids.length > 1 ? (
        <>
          <CoverSlides ids={ids} alt={alt} />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark/85 via-brand-dark/30 to-transparent" />
        </>
      ) : ids.length === 1 ? (
        <>
          <img src={`/api/files/${ids[0]}`} alt={alt} className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark/85 via-brand-dark/30 to-transparent" />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-brand-dark via-brand to-accent" />
      )}
      <div className="relative h-full flex items-end gap-3 p-4 sm:p-5">
        <span className="bg-white rounded-xl p-2 shrink-0"><Image src="/logo-cavla.png" alt="CAVLA" width={56} height={45} /></span>
        <div className="text-white">
          <div className="font-semibold text-lg leading-tight drop-shadow">{info?.name ?? "Club Andino Villa La Angostura"}</div>
          {info?.motto && <div className="text-sm text-white/90 drop-shadow">{info.motto}</div>}
          {info?.foundedYear && <div className="text-xs text-white/75">Desde {info.foundedYear}</div>}
        </div>
      </div>
    </div>
  );
}
