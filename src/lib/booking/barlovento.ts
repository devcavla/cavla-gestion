import "server-only";
import { db } from "../db";
import { arDay } from "./rules";
import { parseDay } from "../dates";
import { parcelsForDay } from "./parcels";

export async function barloventoData(fecha: string | undefined, opts: { showNames: boolean; linkBase?: string }) {
  const f = await db.facility.findUnique({ where: { slug: "barlovento" }, include: { mapPoints: true } });
  if (!f) return null;
  let day = arDay(new Date());
  try { if (fecha) day = parseDay(fecha); } catch { /* fecha inválida → hoy */ }
  const units = await parcelsForDay(f.id, day, opts);
  const rates = await db.rate.findMany({ where: { facilityId: f.id, validFrom: { lte: day }, OR: [{ validTo: null }, { validTo: { gt: day } }] }, orderBy: { validFrom: "desc" } });
  const r = (concept: string, cat: string) => Number(rates.find((x) => x.concept === concept && x.category === cat)?.amount ?? 0);
  return {
    facility: f, day, units,
    points: f.mapPoints.map((p) => ({ id: p.id, kind: p.kind, label: p.label, x: p.mapX, y: p.mapY })),
    mapUrl: f.mapFileId ? `/api/files/${f.mapFileId}` : null,
    rates: { socio: r("UNIT_PER_DAY", "SOCIO"), noSocio: r("UNIT_PER_DAY", "NO_SOCIO"), grill: r("GRILL_PER_DAY", "NO_SOCIO"), grillSocio: r("GRILL_PER_DAY", "SOCIO"), court: r("COURT_PER_HOUR", "NO_SOCIO"), courtSocio: r("COURT_PER_HOUR", "SOCIO") },
  };
}
