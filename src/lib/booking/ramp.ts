import "server-only";
import { db } from "../db";
import { addDays } from "../dates";
import { arDay, readRampSettings, rampSlots } from "./rules";
import { RAMP_HOLDING, closedDays } from "./engine";

export const VEHICLES = { AUTO: "Auto", CAMIONETA: "Camioneta", TRACCION_SIMPLE: "Tracción simple", DOBLE_TRACCION: "Doble tracción" } as const;
export const OPERATIONS = { BOTADO: "Botado (bajar)", VARADO: "Varado (sacar)" } as const;

/** Datos de la rampa: turnos, ocupación de los próximos días, imágenes y tarifas */
export async function rampPageData(days = 45) {
  const f = await db.facility.findFirst({ where: { kind: "RAMP" } });
  if (!f) return null;
  const s = readRampSettings(f.settings);
  const from = arDay(new Date());
  const to = addDays(from, days);
  const [bookings, closed, general, rates] = await Promise.all([
    db.booking.findMany({
      where: { facilityId: f.id, checkIn: { gte: from, lt: to }, startTime: { not: null }, OR: [{ status: { in: [...RAMP_HOLDING] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }] },
      select: { checkIn: true, startTime: true },
    }),
    closedDays(f.id, from, to),
    db.fileObject.findFirst({ where: { entity: "Facility", entityId: f.id, category: "Vista general" }, orderBy: { createdAt: "desc" } }),
    db.rate.findMany({ where: { facilityId: f.id, concept: "MANEUVER", validTo: null } }),
  ]);
  const busy: Record<string, string[]> = {};
  for (const b of bookings) (busy[b.checkIn.toISOString().slice(0, 10)] ??= []).push(b.startTime!);
  return {
    facility: f, settings: s, slots: rampSlots(s), busy, closed: [...closed],
    minDate: new Date(Date.now() + s.minLeadHours * 3600000 - 3 * 3600000).toISOString().slice(0, 10),
    maxDate: to.toISOString().slice(0, 10),
    mapUrl: f.mapFileId ? `/api/files/${f.mapFileId}` : null,
    generalUrl: general ? `/api/files/${general.id}` : null,
    rates: { socio: Number(rates.find((r) => r.category === "SOCIO")?.amount ?? 0), noSocio: Number(rates.find((r) => r.category === "NO_SOCIO")?.amount ?? 0) },
  };
}
