import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import type { BookingChannel, Prisma } from "@prisma/client";
import { db } from "../db";
import { addDays, nightsBetween } from "../dates";
import { UserError } from "../action";
import { recordPaymentInCash } from "../cash";
import { checkBookingWindow, holdUntil, quote, readSettings, resolveGuest, timesOverlap, readRampSettings, isValidSlot, addMinutes, type GuestIn, type PriceCategory } from "./rules";

export const ACTIVE_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] as const;

// ───────── Tokens de acceso del titular (link sin cuenta) ─────────
export function newAccessToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}
export function tokenMatches(token: string | undefined | null, hash: string | null) {
  if (!token || !hash) return false;
  const a = Buffer.from(createHash("sha256").update(token).digest("hex"));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O/1/I
export function newBookingCode(prefix: string) {
  const b = randomBytes(6);
  return `${prefix}-${Array.from(b, (x) => ALPHA[x % ALPHA.length]).join("")}`;
}

/** Libera cupos retenidos vencidos (también lo corre /api/cron/expire-holds). */
export async function expireHolds(tx: Prisma.TransactionClient | typeof db = db) {
  const r = await tx.booking.updateMany({ where: { status: "PENDING_PAYMENT", holdExpiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  return r.count;
}

const people = (b: { adultsMember: number; adultsNonMember: number; minorsMember: number; minorsNonMember: number }) =>
  b.adultsMember + b.adultsNonMember + b.minorsMember + b.minorsNonMember;

/** Personas por noche en [from, to) */
export async function occupancy(facilityId: string, from: Date, to: Date, tx: Prisma.TransactionClient | typeof db = db) {
  const now = new Date();
  const bookings = await tx.booking.findMany({
    where: {
      facilityId,
      checkIn: { lt: to },
      checkOut: { gt: from },
      OR: [{ status: { in: ["CONFIRMED", "CHECKED_IN"] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } }],
    },
    select: { checkIn: true, checkOut: true, adultsMember: true, adultsNonMember: true, minorsMember: true, minorsNonMember: true },
  });
  const map = new Map<string, number>();
  for (let d = from; d < to; d = addDays(d, 1)) map.set(d.toISOString().slice(0, 10), 0);
  for (const b of bookings) {
    for (let d = b.checkIn; d < b.checkOut; d = addDays(d, 1)) {
      const k = d.toISOString().slice(0, 10);
      if (map.has(k)) map.set(k, map.get(k)! + people(b));
    }
  }
  return map;
}

export async function closedDays(facilityId: string, from: Date, to: Date) {
  const bl = await db.blackout.findMany({ where: { facilityId, from: { lt: to }, to: { gt: from } } });
  const set = new Set<string>();
  for (const b of bl) for (let d = b.from; d < b.to; d = addDays(d, 1)) set.add(d.toISOString().slice(0, 10));
  return set;
}

export async function currentRates(facilityId: string, day: Date) {
  const rates = await db.rate.findMany({
    where: { facilityId, concept: "NIGHT_PER_PERSON", validFrom: { lte: day }, OR: [{ validTo: null }, { validTo: { gt: day } }] },
    orderBy: { validFrom: "desc" },
  });
  const out: Partial<Record<PriceCategory, number>> = {};
  for (const r of rates) if (out[r.category] === undefined) out[r.category] = Number(r.amount);
  return out;
}

export type CreateBookingInput = {
  facilitySlug: string;
  checkIn: Date;
  nights: number;
  guests: GuestIn[];
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  acceptRules: boolean;
  notes?: string;
};
export type CreateBookingCtx = { channel: BookingChannel; memberId?: string | null; userId?: string | null; ip?: string | null; staffOverride?: boolean };

export async function createBooking(input: CreateBookingInput, ctx: CreateBookingCtx) {
  const facility = await db.facility.findUnique({ where: { slug: input.facilitySlug } });
  if (!facility || !facility.active || facility.kind !== "LODGING") throw new UserError("Instalación no disponible");
  if (ctx.channel === "WEB_PUBLICA" && !facility.publicBooking) throw new UserError("Esta instalación sólo acepta reservas de socios");
  const s = readSettings(facility.settings);
  const now = new Date();

  if (!input.acceptRules) throw new UserError("Tenés que aceptar el reglamento del refugio");
  if (input.nights < 1 || (facility.maxNights && input.nights > facility.maxNights)) throw new UserError(`Máximo ${facility.maxNights} pernocte(s) por grupo`);
  if (input.guests.length === 0) throw new UserError("Cargá al menos una persona");
  if (input.guests.length > facility.capacity) throw new UserError(`Máximo ${facility.capacity} personas`);
  const dnis = input.guests.map((g) => g.dni);
  if (new Set(dnis).size !== dnis.length) throw new UserError("Hay DNI repetidos en la nómina");
  if (input.guests.every((g) => g.isMinor)) throw new UserError("Debe haber al menos un mayor responsable");

  const checkOut = addDays(input.checkIn, input.nights);
  if (!ctx.staffOverride) {
    for (let d = input.checkIn; d < checkOut; d = addDays(d, 1)) {
      const w = checkBookingWindow(d, now, s);
      if (!w.ok) throw new UserError(w.reason);
    }
  }
  const closed = await closedDays(facility.id, input.checkIn, checkOut);
  if (closed.size) throw new UserError("El refugio está cerrado en esa fecha");

  // Anti-abuso: no más de 3 reservas impagas por IP (evita bloquear el refugio con reservas falsas)
  if (ctx.channel === "WEB_PUBLICA" && ctx.ip) {
    const pending = await db.booking.count({ where: { rulesAcceptIp: ctx.ip, status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } } });
    if (pending >= 3) throw new UserError("Tenés demasiadas reservas pendientes de pago. Pagá o esperá a que venzan.");
  }

  const members = await db.member.findMany({ where: { dni: { in: dnis }, status: "ACTIVO" }, select: { id: true, dni: true } });
  const resolved = input.guests.map((g) => resolveGuest(g, new Map(members.map((m) => [m.dni, m.id]))));
  const rates = await currentRates(facility.id, input.checkIn);
  const q = quote(resolved, input.nights, rates);
  const needsReview = resolved.some((g) => g.affiliation === "CAB" && !g.verified);
  const { token, hash } = newAccessToken();
  const n = (c: PriceCategory) => resolved.filter((g) => g.category === c).length;

  const booking = await db.$transaction(async (tx) => {
    // Lock por instalación: serializa altas concurrentes → sin sobreventa aunque haya N réplicas
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${facility.id}))`;
    await expireHolds(tx);
    const occ = await occupancy(facility.id, input.checkIn, checkOut, tx);
    for (const [day, used] of occ) {
      if (used + resolved.length > facility.capacity) throw new UserError(`No hay lugar el ${day.split("-").reverse().join("/")}: quedan ${Math.max(0, facility.capacity - used)} lugares`);
    }
    // Una misma persona no puede estar en dos reservas activas la misma noche
    const dup = await tx.guest.findFirst({
      where: { dni: { in: dnis }, booking: { facilityId: facility.id, checkIn: { lt: checkOut }, checkOut: { gt: input.checkIn }, status: { in: [...ACTIVE_STATUSES] }, OR: [{ status: { not: "PENDING_PAYMENT" } }, { holdExpiresAt: { gt: now } }] } },
    });
    if (dup) throw new UserError(`El DNI ${dup.dni} ya figura en otra reserva para esa fecha`);

    return tx.booking.create({
      data: {
        code: newBookingCode(facility.slug.slice(0, 3).toUpperCase()),
        facilityId: facility.id,
        checkIn: input.checkIn,
        checkOut,
        status: q.total === 0 ? "CONFIRMED" : "PENDING_PAYMENT",
        channel: ctx.channel,
        holdExpiresAt: q.total === 0 ? null : holdUntil(now, input.checkIn, s),
        memberId: ctx.memberId ?? null,
        contactName: input.contactName,
        contactEmail: input.contactEmail ?? null,
        contactPhone: input.contactPhone ?? null,
        contactDni: input.guests[0].dni,
        adultsMember: n("SOCIO"), adultsNonMember: n("NO_SOCIO"), minorsMember: n("MENOR_SOCIO"), minorsNonMember: n("MENOR_NO_SOCIO"),
        total: q.total,
        notes: input.notes ?? null,
        createdById: ctx.userId ?? null,
        accessTokenHash: hash,
        rulesAcceptedAt: now, rulesVersion: facility.rulesVersion, rulesAcceptIp: ctx.ip ?? null,
        needsReview,
        lines: { create: q.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, subtotal: l.subtotal })) },
        guests: { create: resolved.map((g) => ({ fullName: g.fullName, dni: g.dni, isMember: g.isMember, isMinor: g.isMinor, affiliation: g.affiliation, memberId: g.memberId, verified: g.verified })) },
      },
    });
  });
  return { booking, token };
}

/** Disponibilidad pública: días habilitados con lugares libres */
export async function availability(facilityId: string, from: Date, to: Date) {
  const f = await db.facility.findUniqueOrThrow({ where: { id: facilityId } });
  const s = readSettings(f.settings);
  const [occ, closed] = await Promise.all([occupancy(facilityId, from, to), closedDays(facilityId, from, to)]);
  const now = new Date();
  return [...occ.entries()].map(([day, used]) => {
    const d = new Date(`${day}T00:00:00Z`);
    const w = checkBookingWindow(d, now, s);
    const isClosed = closed.has(day);
    return { day, used, free: isClosed ? 0 : Math.max(0, f.capacity - used), bookable: w.ok && !isClosed && used < f.capacity, reason: isClosed ? "Cerrado" : w.ok ? null : w.reason };
  });
}

/** Aplica un pago aprobado (idempotente por payment.id), confirma si se completó el total y lo registra en caja */
export async function applyApprovedPayment(tx: Prisma.TransactionClient, paymentId: string, userId?: string | null) {
  const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { booking: true } });
  const paid = Number(p.booking.paid) + Number(p.amount);
  const confirm = paid >= Number(p.booking.total) && p.booking.status === "PENDING_PAYMENT";
  await tx.booking.update({
    where: { id: p.bookingId },
    data: { paid, ...(confirm ? { status: "CONFIRMED", holdExpiresAt: null } : {}) },
  });
  await recordPaymentInCash(tx, paymentId, userId);
}

export { nightsBetween };

// ───────── Barlovento: parcelas numeradas por día y cancha por horario ─────────
/** Horas entre "HH:MM" (redondeado a media hora hacia arriba) */
export function hoursBetween(a: string, b: string) {
  const m = Number(b.slice(0, 2)) * 60 + Number(b.slice(3, 5)) - (Number(a.slice(0, 2)) * 60 + Number(a.slice(3, 5)));
  return Math.ceil(m / 30) / 2;
}
export type ParcelBookingInput = {
  unitId: string;
  day: Date;
  startTime?: string | null;
  endTime?: string | null;
  memberNumber?: number | null; // responsable socio
  contactName: string; // responsable (si no es socio, nombre y apellido)
  contactDni?: string | null;
  contactPhone?: string | null;
  people: number;
  useGrill: boolean;
  notes?: string | null;
};

export async function createParcelBooking(input: ParcelBookingInput, ctx: CreateBookingCtx) {
  const unit = await db.unit.findUnique({ where: { id: input.unitId }, include: { facility: true } });
  if (!unit || !unit.active || unit.facility.kind !== "DAY_USE") throw new UserError("Parcela no disponible");
  const f = unit.facility;
  if (input.startTime && input.endTime && input.endTime <= input.startTime) throw new UserError("La hora de fin debe ser posterior al inicio");
  const court = unit.kind === "COURT";
  if (court && (!input.startTime || !input.endTime)) throw new UserError("Indicá el horario de la cancha (desde / hasta)");
  // Las parcelas se asignan por día completo: se ignora cualquier horario que llegue del cliente
  const startTime = court ? input.startTime! : null;
  const endTime = court ? input.endTime! : null;
  if (input.people < 1) throw new UserError("Indicá la cantidad de personas");
  const unitName = court ? (unit.label ?? "La cancha") : `La parcela ${unit.number}`;
  if (unit.maxPeople && input.people > unit.maxPeople) throw new UserError(`${unitName} admite hasta ${unit.maxPeople} personas`);
  if (input.day < addDays(new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z"), ctx.staffOverride ? -7 : 0)) throw new UserError("La fecha ya pasó");
  const closed = await closedDays(f.id, input.day, addDays(input.day, 1));
  if (closed.size) throw new UserError("Barlovento está cerrado ese día");

  let member: { id: string; firstName: string; lastName: string; dni: string; status: string } | null = null;
  if (input.memberNumber) {
    member = await db.member.findUnique({ where: { number: input.memberNumber }, select: { id: true, firstName: true, lastName: true, dni: true, status: true } });
    if (!member) throw new UserError(`No existe el socio nº ${input.memberNumber}`);
    if (member.status !== "ACTIVO") throw new UserError(`El socio nº ${input.memberNumber} está ${member.status}`);
  } else if (ctx.memberId) {
    member = await db.member.findUnique({ where: { id: ctx.memberId }, select: { id: true, firstName: true, lastName: true, dni: true, status: true } });
    if (!member || member.status !== "ACTIVO") throw new UserError("Tu ficha de socio no está activa");
  }
  if ((unit.membersOnly || !f.publicBooking) && !member && !ctx.staffOverride) throw new UserError("Las parcelas son para socios");

  // Tarifa: parcela por día (+ parrilla) o cancha por hora, según socio/no socio
  const cat = member ? "SOCIO" : "NO_SOCIO";
  const rates = await db.rate.findMany({
    where: { facilityId: f.id, category: cat, concept: { in: ["UNIT_PER_DAY", "GRILL_PER_DAY", "COURT_PER_HOUR"] }, validFrom: { lte: input.day }, OR: [{ validTo: null }, { validTo: { gt: input.day } }] },
    orderBy: { validFrom: "desc" },
  });
  const rate = (c: string) => Number(rates.find((r) => r.concept === c)?.amount ?? 0);
  const hours = court ? hoursBetween(input.startTime!, input.endTime!) : 0;
  const lines = court
    ? [{ description: `${unit.label ?? "Cancha"} ${input.startTime}–${input.endTime} (${hours} h)${member ? " – socio" : ""}`, quantity: 1, unitPrice: rate("COURT_PER_HOUR") * hours, subtotal: rate("COURT_PER_HOUR") * hours }]
    : [{ description: `Parcela ${unit.number}${member ? " (socio)" : ""}`, quantity: 1, unitPrice: rate("UNIT_PER_DAY"), subtotal: rate("UNIT_PER_DAY") }];
  if (!court && input.useGrill && unit.hasGrill && rate("GRILL_PER_DAY") > 0) lines.push({ description: "Uso de parrilla", quantity: 1, unitPrice: rate("GRILL_PER_DAY"), subtotal: rate("GRILL_PER_DAY") });
  const total = lines.reduce((a, l) => a + l.subtotal, 0);
  const { hash } = newAccessToken();

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${f.id}))`;
    await expireHolds(tx);
    const sameDay = await tx.booking.findMany({
      where: { unitId: unit.id, checkIn: input.day, OR: [{ status: { in: ["CONFIRMED", "CHECKED_IN"] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }] },
      select: { startTime: true, endTime: true, contactName: true },
    });
    const clash = sameDay.find((b) => timesOverlap(b, { startTime, endTime }));
    if (clash) throw new UserError(`${unitName} ya está ${court ? "reservada" : "asignada"} ese día${clash.startTime ? ` (${clash.startTime}–${clash.endTime})` : ""}`);

    return tx.booking.create({
      data: {
        code: newBookingCode("BAR"),
        facilityId: f.id,
        unitId: unit.id,
        checkIn: input.day,
        checkOut: addDays(input.day, 1),
        startTime,
        endTime,
        status: total === 0 ? "CONFIRMED" : "PENDING_PAYMENT",
        holdExpiresAt: total === 0 ? null : new Date(Date.now() + 24 * 3600000),
        channel: ctx.channel,
        memberId: member?.id ?? null,
        contactName: member ? `${member.firstName} ${member.lastName}` : input.contactName,
        contactDni: member?.dni ?? input.contactDni ?? null,
        contactPhone: input.contactPhone ?? null,
        adultsMember: member ? input.people : 0,
        adultsNonMember: member ? 0 : input.people,
        useGrill: !court && input.useGrill && unit.hasGrill,
        total,
        notes: input.notes ?? null,
        createdById: ctx.userId ?? null,
        accessTokenHash: hash,
        lines: { create: lines },
      },
    });
  });
}

// ───────── Rampa del Náutico ─────────
export const RAMP_HOLDING = ["REQUESTED", "CONFIRMED", "CHECKED_IN"] as const;

/** Turnos ocupados de la rampa en un día (las solicitudes también retienen su turno propuesto) */
export async function rampBusy(facilityId: string, day: Date, tx: Prisma.TransactionClient | typeof db = db, excludeId?: string) {
  return tx.booking.findMany({
    where: {
      facilityId, checkIn: day, startTime: { not: null }, ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [{ status: { in: [...RAMP_HOLDING] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }],
    },
    select: { id: true, code: true, startTime: true, endTime: true, contactName: true, status: true, details: true },
  });
}

export type RampDetails = {
  operation: "BOTADO" | "VARADO";
  boatName: string;
  registration: string; // matrícula / REY
  length: string; // eslora
  beam: string; // manga
  vehicle: "AUTO" | "CAMIONETA" | "TRACCION_SIMPLE" | "DOBLE_TRACCION";
  people: number;
};

export type RampRequestInput = {
  day: Date;
  startTime?: string | null; // turno propuesto (opcional)
  contactName: string;
  contactPhone: string;
  contactEmail?: string | null;
  contactDni: string;
  details: RampDetails;
  acceptRules: boolean;
  notes?: string | null;
};

export async function createRampRequest(input: RampRequestInput, ctx: CreateBookingCtx) {
  const f = await db.facility.findFirst({ where: { kind: "RAMP", active: true }, include: { units: { where: { active: true }, take: 1 } } });
  if (!f) throw new UserError("La rampa no está disponible");
  const s = readRampSettings(f.settings);
  if (!input.acceptRules) throw new UserError("Tenés que aceptar las condiciones / reglamento");
  const now = new Date();
  const earliest = new Date(now.getTime() + (ctx.staffOverride ? -7 * 86400000 : s.minLeadHours * 3600000));
  if (input.day.getTime() + 24 * 3600000 <= earliest.getTime()) throw new UserError(ctx.staffOverride ? "La fecha ya pasó" : `Pedí el turno con al menos ${s.minLeadHours} h de anticipación`);
  const closed = await closedDays(f.id, input.day, addDays(input.day, 1));
  if (closed.size) throw new UserError("La rampa no opera ese día");
  if (input.startTime && !isValidSlot(input.startTime, s)) throw new UserError("Turno fuera del horario de la rampa");

  // Socio: por sesión (portal) o por DNI contra el padrón de socios activos
  const member = ctx.memberId
    ? await db.member.findUnique({ where: { id: ctx.memberId } })
    : await db.member.findFirst({ where: { dni: input.contactDni, status: "ACTIVO" } });
  const isMember = !!member && member.status === "ACTIVO";
  const rate = await db.rate.findFirst({
    where: { facilityId: f.id, concept: "MANEUVER", category: isMember ? "SOCIO" : "NO_SOCIO", validFrom: { lte: input.day }, OR: [{ validTo: null }, { validTo: { gt: input.day } }] },
    orderBy: { validFrom: "desc" },
  });
  const price = Number(rate?.amount ?? 0);
  const { hash, token } = newAccessToken();

  const booking = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${f.id}))`;
    await expireHolds(tx);
    if (input.startTime) {
      const end = addMinutes(input.startTime, s.slotMinutes);
      const busy = await rampBusy(f.id, input.day, tx);
      if (busy.some((b) => timesOverlap(b, { startTime: input.startTime!, endTime: end }))) throw new UserError(`El turno de las ${input.startTime} ya está tomado: elegí otro`);
    }
    return tx.booking.create({
      data: {
        code: newBookingCode("RAM"),
        facilityId: f.id,
        unitId: f.units[0]?.id ?? null,
        checkIn: input.day,
        checkOut: addDays(input.day, 1),
        startTime: input.startTime ?? null,
        endTime: input.startTime ? addMinutes(input.startTime, s.slotMinutes) : null,
        status: "REQUESTED",
        channel: ctx.channel,
        memberId: isMember ? member!.id : null,
        contactName: isMember ? `${member!.firstName} ${member!.lastName}` : input.contactName,
        contactDni: isMember ? member!.dni : input.contactDni,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail ?? null,
        adultsMember: isMember ? input.details.people : 0,
        adultsNonMember: isMember ? 0 : input.details.people,
        details: input.details,
        total: price,
        notes: input.notes ?? null,
        createdById: ctx.userId ?? null,
        accessTokenHash: hash,
        rulesAcceptedAt: now, rulesVersion: f.rulesVersion, rulesAcceptIp: ctx.ip ?? null,
        lines: { create: [{ description: `Maniobra de ${input.details.operation === "BOTADO" ? "botado" : "varado"} (${s.slotMinutes} min)${isMember ? " – socio" : ""}`, quantity: 1, unitPrice: price, subtotal: price }] },
      },
    });
  });
  return { booking, token };
}
