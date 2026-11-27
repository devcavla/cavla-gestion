import "server-only";
import { db } from "../db";
import type { MapUnit } from "@/components/booking/parcel-map";

/** Parcelas de una instalación con su ocupación del día */
export async function parcelsForDay(facilityId: string, day: Date, opts: { showNames: boolean; linkBase?: string }) {
  const [units, bookings] = await Promise.all([
    db.unit.findMany({ where: { facilityId, active: true }, orderBy: [{ kind: "asc" }, { number: "asc" }] }),
    db.booking.findMany({
      where: { facilityId, checkIn: day, unitId: { not: null }, OR: [{ status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }] },
      select: { id: true, code: true, unitId: true, contactName: true, startTime: true, endTime: true },
    }),
  ]);
  return units.map<MapUnit>((u) => ({
    id: u.id, number: u.number, label: u.label, hasGrill: u.hasGrill, x: u.mapX, y: u.mapY, kind: u.kind, w: u.mapW, h: u.mapH,
    // Los socios no ven nombres de otros socios (privacidad): sólo "ocupada"
    busy: bookings.filter((b) => b.unitId === u.id).map((b) => ({
      who: opts.showNames ? b.contactName : "Ocupada",
      time: b.startTime ? `${b.startTime}–${b.endTime ?? ""}` : null,
      code: opts.showNames ? b.code : "",
      href: opts.linkBase ? `${opts.linkBase}/${b.id}` : undefined,
    })),
  }));
}
