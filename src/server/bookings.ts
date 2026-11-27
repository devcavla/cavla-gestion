"use server";
import { z } from "zod";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Booking, BookingStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, requirePermission, hasPerm, type CurrentUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr, reqStr, time, checkbox } from "@/lib/form";
import { parseDay } from "@/lib/dates";
import { sniff } from "@/lib/sniff";
import { putObject, MAX_FILE_BYTES } from "@/lib/s3";
import { assertActivityInScope } from "@/lib/scope";
import { createBooking, createParcelBooking, createRampRequest, rampBusy, tokenMatches, applyApprovedPayment, expireHolds } from "@/lib/booking/engine";
import { readSettings, cutoffFor, readRampSettings, isValidSlot, addMinutes, timesOverlap, type GuestIn } from "@/lib/booking/rules";
import { paymentProvider } from "@/lib/payments";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
}

// ───────────────────── Formulario de alta (refugio) ─────────────────────
const dni = z.string().trim().regex(/^\d{6,9}$/, "DNI: sólo números (6 a 9 dígitos)");
const guestSchema = z.object({
  fullName: z.string().trim().min(3, "Nombre y apellido de cada persona").max(120),
  dni,
  isMinor: z.boolean(),
  affiliation: z.enum(["CAVLA", "CAB", "NINGUNA"]),
});

function parseLodgingForm(fd: FormData) {
  if (String(fd.get("website") ?? "")) throw new UserError("Solicitud inválida"); // honeypot anti-bots
  const names = fd.getAll("guest_name").map(String);
  const guests: GuestIn[] = names.map((n, i) =>
    guestSchema.parse({ fullName: n, dni: String(fd.getAll("guest_dni")[i] ?? ""), isMinor: String(fd.getAll("guest_minor")[i] ?? "no") === "si", affiliation: String(fd.getAll("guest_aff")[i] ?? "NINGUNA") }),
  ).filter((g) => g.fullName);
  return {
    checkIn: parseDay(z.string().parse(fd.get("date"))),
    nights: 1,
    guests,
    contactName: reqStr(120).parse(fd.get("contactName")),
    contactEmail: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().email("Email inválido").optional()).parse(fd.get("contactEmail")),
    contactPhone: reqStr(40).parse(fd.get("contactPhone")),
    acceptRules: fd.get("acceptRules") === "on",
    notes: optStr.parse(fd.get("notes")),
  };
}

/** Reserva desde la web pública o el portal del socio (mismo formulario) */
export async function createLodgingBooking(slug: string, _: ActionState, fd: FormData) {
  let dest: string | null = null;
  const r = await run(async () => {
    const input = { ...parseLodgingForm(fd), facilitySlug: slug };
    const u = await getCurrentUser();
    const isMember = !!u?.memberId && u.role.key === "SOCIO";
    const { booking, token } = await createBooking(input, { channel: isMember ? "PORTAL_SOCIO" : "WEB_PUBLICA", memberId: isMember ? u!.memberId : null, userId: u?.id ?? null, ip: await clientIp() });
    await audit(u?.id ?? null, "booking.create", "Booking", booking.id, { code: booking.code, channel: booking.channel, total: Number(booking.total) });
    dest = isMember ? `/socios/reservas/${booking.code}` : `/reservas/estado/${booking.code}?t=${token}`;
  });
  if (dest) redirect(dest);
  return r;
}

// ───────────────────── Acceso del titular ─────────────────────
/** El titular accede con el token del link o, si es socio, con su sesión. Devuelve null si no corresponde. */
async function customerBooking(code: string, token: string | null) {
  const b = await db.booking.findUnique({ where: { code }, include: { facility: true } });
  if (!b) return null;
  if (token && tokenMatches(token, b.accessTokenHash)) return b;
  const u = await getCurrentUser();
  if (u?.memberId && b.memberId === u.memberId) return b;
  return null;
}

export async function customerUpload(code: string, token: string | null, kind: "pago" | "trekking" | "seguro", _: ActionState, fd: FormData) {
  return run(async () => {
    const b = await customerBooking(code, token);
    if (!b) throw new Error("No autorizado");
    const allowed = kind === "seguro" ? ["REQUESTED", "PENDING_PAYMENT", "CONFIRMED"] : ["PENDING_PAYMENT", "CONFIRMED"];
    if (!allowed.includes(b.status)) throw new UserError(kind === "pago" && b.status === "REQUESTED" ? "Esperá a que el club confirme el horario para pagar" : "La reserva no admite cambios");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí un archivo");
    if (file.size > MAX_FILE_BYTES) throw new UserError("Máximo 10 MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniff(bytes);
    if (!type) throw new UserError("Formato no permitido (PDF, JPG, PNG o WEBP)");
    const key = await putObject("booking", b.id, file.name, type, bytes);
    const f = await db.fileObject.create({
      data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "Booking", entityId: b.id, category: kind === "pago" ? "Comprobante de pago" : kind === "seguro" ? "Póliza de seguro RC" : "Registro de trekking PNNH" },
    });
    if (kind === "pago") {
      const pending = Number(b.total) - Number(b.paid);
      if (pending <= 0) throw new UserError("La reserva ya está paga");
      await db.payment.create({ data: { bookingId: b.id, provider: "manual", method: "TRANSFERENCIA", status: "PENDING", amount: pending, receiptFileId: f.id } });
    }
    await audit(null, `booking.customer_upload_${kind}`, "Booking", b.id, { fileId: f.id });
    return kind === "pago" ? "Comprobante enviado: lo validamos y te confirmamos" : kind === "seguro" ? "Póliza enviada" : "Registro de trekking enviado";
  });
}

export async function customerCancel(code: string, token: string | null, _: ActionState) {
  return run(async () => {
    const b = await customerBooking(code, token);
    if (!b) throw new Error("No autorizado");
    if (!["REQUESTED", "PENDING_PAYMENT", "CONFIRMED"].includes(b.status)) throw new UserError("La reserva no se puede cancelar");
    const limit = b.facility.kind === "RAMP" ? b.checkIn : cutoffFor(b.checkIn, readSettings(b.facility.settings));
    if (new Date() >= limit) throw new UserError("Pasó el horario límite: comunicate con el club");
    await db.booking.update({
      where: { id: b.id },
      data: { status: "CANCELLED", cancelReason: "Cancelada por el titular", needsReview: Number(b.paid) > 0 ? true : b.needsReview },
    });
    await audit(null, "booking.customer_cancel", "Booking", b.id);
    return Number(b.paid) > 0 ? "Reserva cancelada. El club se va a contactar por el reintegro." : "Reserva cancelada";
  });
}

export async function startOnlinePayment(code: string, token: string | null) {
  const b = await customerBooking(code, token);
  if (!b || b.status !== "PENDING_PAYMENT") throw new Error("No autorizado");
  const p = paymentProvider();
  if (!p.online || !p.createCheckout) throw new Error("Pago online no habilitado");
  const appUrl = process.env.APP_URL ?? "";
  const back = b.memberId ? `${appUrl}/socios/reservas/${b.code}` : `${appUrl}/reservas/estado/${b.code}?t=${token}`;
  const amount = Number(b.total) - Number(b.paid);
  const c = await p.createCheckout({ id: b.id, code: b.code, description: `${b.facility.name} · ${b.code}`, amount, expiresAt: b.holdExpiresAt, returnUrl: back });
  await db.payment.create({ data: { bookingId: b.id, provider: p.id, method: "MERCADOPAGO", status: "PENDING", amount, externalId: `mp-pref-${c.externalId}`, checkoutUrl: c.url } });
  redirect(c.url);
}

// ───────────────────── Staff ─────────────────────
async function staffBooking(u: CurrentUser, bookingId: string) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { facility: true } });
  assertActivityInScope(u, b.facility.activityId);
  return b;
}
const touch = (b: Pick<Booking, "id">) => {
  revalidatePath(`/admin/reservas/${b.id}`);
  revalidatePath("/admin/reservas");
};

export async function staffCreateLodging(slug: string, _: ActionState, fd: FormData) {
  let dest: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const f = await db.facility.findUniqueOrThrow({ where: { slug } });
    assertActivityInScope(u, f.activityId);
    const input = { ...parseLodgingForm(fd), facilitySlug: slug };
    // El staff puede cargar fuera de la ventana (ej. reserva telefónica tardía), pero no exceder capacidad
    const { booking } = await createBooking(input, { channel: "BACKOFFICE", userId: u.id, ip: await clientIp(), staffOverride: true });
    await audit(u.id, "booking.create", "Booking", booking.id, { code: booking.code, channel: "BACKOFFICE" });
    dest = `/admin/reservas/${booking.id}`;
  });
  if (dest) redirect(dest);
  return r;
}

const parcelSchema = z.object({
  unitId: reqStr(),
  date: z.string(),
  startTime: z.preprocess((v) => (v === "" || v == null ? undefined : v), time.optional()),
  endTime: z.preprocess((v) => (v === "" || v == null ? undefined : v), time.optional()),
  memberNumber: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().positive().optional()),
  contactName: optStr,
  contactDni: optStr,
  contactPhone: optStr,
  people: z.coerce.number().int().min(1).max(50),
  useGrill: checkbox,
  notes: optStr,
});

/** Asignación de parcela de Barlovento (staff o socio desde el portal) */
export async function assignParcel(_: ActionState, fd: FormData) {
  let dest: string | null = null;
  const r = await run(async () => {
    const u = await getCurrentUser();
    if (!u) redirect("/login");
    const d = parcelSchema.parse(Object.fromEntries(fd.entries()));
    const unit = await db.unit.findUniqueOrThrow({ where: { id: d.unitId }, include: { facility: true } });
    const staff = hasPerm(u, "bookings.manage");
    if (staff) assertActivityInScope(u, unit.facility.activityId);
    else if (!(u.role.key === "SOCIO" && u.memberId)) throw new Error("No autorizado");
    if (!staff && d.memberNumber) throw new Error("No autorizado"); // un socio sólo reserva a su nombre
    if (!d.memberNumber && staff && !d.contactName) throw new UserError("Indicá el socio (nº) o el nombre y apellido del responsable");
    const b = await createParcelBooking(
      { unitId: d.unitId, day: parseDay(d.date), startTime: d.startTime, endTime: d.endTime, memberNumber: staff ? d.memberNumber : null, contactName: d.contactName ?? "", contactDni: d.contactDni, contactPhone: d.contactPhone, people: d.people, useGrill: d.useGrill, notes: d.notes },
      { channel: staff ? "BACKOFFICE" : "PORTAL_SOCIO", userId: u.id, memberId: staff ? null : u.memberId, staffOverride: staff },
    );
    await audit(u.id, "booking.parcel_assign", "Booking", b.id, { code: b.code, unit: unit.number, day: d.date });
    dest = staff ? `/admin/reservas/${b.id}` : `/socios/reservas/${b.code}`;
  });
  if (dest) redirect(dest);
  return r;
}

export async function approvePayment(paymentId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("payments.manage", { action: true });
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const b = await staffBooking(u, p.bookingId);
    await db.$transaction(async (tx) => {
      // Idempotente: sólo pasa de PENDING a APPROVED una vez
      const upd = await tx.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "APPROVED" } });
      if (upd.count === 0) throw new UserError("El pago ya fue procesado");
      await applyApprovedPayment(tx, p.id, u.id);
    });
    await audit(u.id, "payment.approve", "Booking", b.id, { paymentId: p.id, amount: Number(p.amount) });
    touch(b);
    return "Pago aprobado";
  });
}

export async function rejectPayment(paymentId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("payments.manage", { action: true });
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const b = await staffBooking(u, p.bookingId);
    const reason = optStr.parse(fd.get("reason")) ?? "Comprobante no válido";
    const upd = await db.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "REJECTED", raw: { reason } } });
    if (upd.count === 0) throw new UserError("El pago ya fue procesado");
    await audit(u.id, "payment.reject", "Booking", b.id, { paymentId: p.id, reason });
    touch(b);
    return "Pago rechazado";
  });
}

export async function registerPayment(bookingId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("payments.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    if (!["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"].includes(b.status)) throw new UserError("La reserva no admite pagos");
    const amount = z.coerce.number().positive("Monto inválido").max(10_000_000).parse(fd.get("amount"));
    const method = z.enum(["EFECTIVO", "TRANSFERENCIA", "TARJETA", "OTRO"]).parse(fd.get("method"));
    await db.$transaction(async (tx) => {
      const p = await tx.payment.create({ data: { bookingId: b.id, provider: "manual", method, status: "APPROVED", amount } });
      await applyApprovedPayment(tx, p.id, u.id);
    });
    await audit(u.id, "payment.register", "Booking", b.id, { amount, method });
    touch(b);
    return "Pago registrado";
  });
}

export async function setTrekking(bookingId: string, ok: boolean, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    await db.booking.update({ where: { id: b.id }, data: { trekkingOk: ok } });
    await audit(u.id, ok ? "booking.trekking_ok" : "booking.trekking_undo", "Booking", b.id);
    touch(b);
    return ok ? "Registro de trekking validado" : "Marcado como pendiente";
  });
}

export async function verifyGuest(guestId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const g = await db.guest.findUniqueOrThrow({ where: { id: guestId } });
    const b = await staffBooking(u, g.bookingId);
    await db.guest.update({ where: { id: g.id }, data: { verified: true } });
    const pending = await db.guest.count({ where: { bookingId: b.id, affiliation: "CAB", verified: false } });
    if (pending === 0) await db.booking.update({ where: { id: b.id }, data: { needsReview: false } });
    await audit(u.id, "booking.guest_verify", "Booking", b.id, { guestId });
    touch(b);
    return "Socio verificado";
  });
}

export async function releaseCode(bookingId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    if (b.status !== "CONFIRMED") throw new UserError("La reserva debe estar confirmada (pagada)");
    if (!b.trekkingOk) throw new UserError("Falta validar el registro de trekking del PNNH");
    if (!b.facility.accessCode) throw new UserError("No hay código de candado cargado en la configuración");
    await db.booking.update({ where: { id: b.id }, data: { accessCode: b.facility.accessCode, codeReleasedAt: new Date() } });
    await audit(u.id, "booking.code_release", "Booking", b.id); // no se registra el código en la auditoría
    touch(b);
    return "Código liberado: el titular lo ve en su reserva";
  });
}

const TRANSITIONS: Partial<Record<BookingStatus, BookingStatus[]>> = {
  REQUESTED: ["CANCELLED"], // se confirma con confirmRampSlot
  PENDING_PAYMENT: ["CANCELLED", "CONFIRMED"],
  CONFIRMED: ["CHECKED_IN", "NO_SHOW", "CANCELLED"],
  CHECKED_IN: ["COMPLETED"],
  EXPIRED: ["PENDING_PAYMENT"],
};

export async function changeStatus(bookingId: string, to: BookingStatus, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    if (!TRANSITIONS[b.status]?.includes(to)) throw new UserError(`No se puede pasar de ${b.status} a ${to}`);
    if (to === "CONFIRMED" && Number(b.paid) < Number(b.total) && !hasPerm(u, "payments.manage")) throw new Error("No autorizado");
    const reason = optStr.parse(fd.get("reason"));
    await db.booking.update({
      where: { id: b.id },
      data: {
        status: to,
        ...(to === "CANCELLED" ? { cancelReason: reason ?? "Cancelada por el club" } : {}),
        ...(to === "CONFIRMED" ? { holdExpiresAt: null } : {}),
        ...(to === "PENDING_PAYMENT" ? { holdExpiresAt: new Date(Date.now() + 24 * 3600000) } : {}),
      },
    });
    await audit(u.id, `booking.status_${to.toLowerCase()}`, "Booking", b.id, { from: b.status, reason: reason ?? null });
    touch(b);
    return "Estado actualizado";
  });
}

export async function saveBookingNotes(bookingId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    await db.booking.update({ where: { id: b.id }, data: { notes: optStr.parse(fd.get("notes")) ?? null } });
    touch(b);
  });
}

// ───────────────────── Configuración de instalaciones ─────────────────────
async function staffFacility(u: CurrentUser, facilityId: string) {
  const f = await db.facility.findUniqueOrThrow({ where: { id: facilityId } });
  assertActivityInScope(u, f.activityId);
  return f;
}

export async function setAccessCode(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const code = z.string().trim().min(3).max(20).parse(fd.get("accessCode"));
    await db.facility.update({ where: { id: f.id }, data: { accessCode: code } });
    await audit(u.id, "facility.access_code_change", "Facility", f.id); // sin el valor
    revalidatePath("/admin/reservas/configuracion");
    return "Código del candado actualizado";
  });
}

export async function saveFacilityConfig(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const d = z.object({
      capacity: z.coerce.number().int().min(1).max(5000),
      maxNights: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(1).max(30).optional()),
      cutoffHour: z.coerce.number().int().min(0).max(23),
      openNextMonthDay: z.coerce.number().int().min(1).max(28),
      holdHours: z.coerce.number().int().min(1).max(168),
      minorAge: z.coerce.number().int().min(0).max(18),
      holidays: z.string().optional(),
      publicBooking: checkbox,
      active: checkbox,
      infoText: optStr,
      rulesText: optStr,
      paymentInfo: optStr,
    }).parse(Object.fromEntries(fd.entries()));
    const holidays = (d.holidays ?? "").split(/[\s,]+/).filter(Boolean);
    for (const h of holidays) parseDay(h);
    const rulesChanged = (d.rulesText ?? null) !== f.rulesText;
    await db.facility.update({
      where: { id: f.id },
      data: {
        capacity: d.capacity, maxNights: d.maxNights ?? null, publicBooking: d.publicBooking, active: d.active,
        infoText: d.infoText ?? null, rulesText: d.rulesText ?? null, paymentInfo: d.paymentInfo ?? null,
        settings: { cutoffHour: d.cutoffHour, openNextMonthDay: d.openNextMonthDay, holdHours: d.holdHours, minorAge: d.minorAge, holidays },
        ...(rulesChanged ? { rulesVersion: { increment: 1 } } : {}),
      },
    });
    await audit(u.id, "facility.update", "Facility", f.id, { rulesChanged });
    revalidatePath("/admin/reservas/configuracion");
  });
}

export async function saveRate(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const d = z.object({
      concept: z.enum(["NIGHT_PER_PERSON", "ENTRY_PER_PERSON", "UNIT_PER_DAY", "GRILL_PER_DAY", "COURT_PER_HOUR", "MANEUVER"]),
      category: z.enum(["SOCIO", "NO_SOCIO", "MENOR_SOCIO", "MENOR_NO_SOCIO"]),
      amount: z.coerce.number().min(0).max(10_000_000),
      validFrom: z.string(),
      label: optStr,
    }).parse(Object.fromEntries(fd.entries()));
    const from = parseDay(d.validFrom);
    await db.$transaction([
      // Versionado: la tarifa vigente se cierra y queda el historial (las reservas ya hechas conservan su precio)
      db.rate.updateMany({ where: { facilityId: f.id, concept: d.concept, category: d.category, validTo: null, validFrom: { lt: from } }, data: { validTo: from } }),
      db.rate.create({ data: { facilityId: f.id, concept: d.concept, category: d.category, amount: d.amount, validFrom: from, label: d.label ?? null } }),
    ]);
    await audit(u.id, "rate.create", "Facility", f.id, d);
    revalidatePath("/admin/reservas/configuracion");
    return "Tarifa guardada";
  });
}

export async function addBlackout(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const from = parseDay(String(fd.get("from")));
    const to = parseDay(String(fd.get("to")));
    if (to < from) throw new UserError("La fecha final es anterior a la inicial");
    await db.blackout.create({ data: { facilityId: f.id, from, to: new Date(to.getTime() + 86400000), reason: optStr.parse(fd.get("reason")) ?? null } });
    await audit(u.id, "facility.blackout_add", "Facility", f.id);
    revalidatePath("/admin/reservas/configuracion");
    return "Cierre agregado";
  });
}

export async function removeBlackout(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const bl = await db.blackout.findUniqueOrThrow({ where: { id } });
    await staffFacility(u, bl.facilityId);
    await db.blackout.delete({ where: { id } });
    revalidatePath("/admin/reservas/configuracion");
    return "Eliminado";
  });
}

export async function saveUnit(unitId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const unit = await db.unit.findUniqueOrThrow({ where: { id: unitId } });
    await staffFacility(u, unit.facilityId);
    const d = z.object({ label: optStr, hasGrill: checkbox, membersOnly: checkbox, active: checkbox, maxPeople: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(1).max(100).optional()) }).parse(Object.fromEntries(fd.entries()));
    await db.unit.update({ where: { id: unit.id }, data: { ...d, label: d.label ?? null, maxPeople: d.maxPeople ?? null } });
    revalidatePath("/admin/reservas/mapa");
  });
}

/** Posición de la parcela sobre la imagen aérea (porcentaje) — desde el editor del mapa */
export async function placeUnit(unitId: string, x: number, y: number) {
  const u = await requirePermission("facilities.manage", { action: true });
  const unit = await db.unit.findUniqueOrThrow({ where: { id: unitId } });
  await staffFacility(u, unit.facilityId);
  const p = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).parse({ x, y });
  await db.unit.update({ where: { id: unit.id }, data: { mapX: p.x, mapY: p.y } });
  await audit(u.id, "unit.place", "Facility", unit.facilityId, { unit: unit.number, ...p });
  revalidatePath("/admin/reservas/mapa");
}

export async function uploadFacilityMap(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí una imagen");
    if (file.size > MAX_FILE_BYTES) throw new UserError("Máximo 10 MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniff(bytes);
    if (!type?.startsWith("image/")) throw new UserError("Subí una imagen JPG, PNG o WEBP");
    const key = await putObject("facility", f.id, file.name, type, bytes);
    const fo = await db.fileObject.create({ data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "Facility", entityId: f.id, category: "Mapa", uploadedById: u.id } });
    await db.facility.update({ where: { id: f.id }, data: { mapFileId: fo.id } });
    await audit(u.id, "facility.map_upload", "Facility", f.id);
    revalidatePath("/admin/reservas/mapa");
    return "Imagen cargada: ahora ubicá cada parcela";
  });
}

export async function runExpireHolds() {
  await requirePermission("bookings.manage", { action: true });
  return expireHolds();
}

// ───────────────────── Ubicación y puntos de interés ─────────────────────
const POINT_KINDS = ["BANO", "CARTEL", "ACCESO", "ESTACIONAMIENTO", "AGUA", "BASURA", "PRIMEROS_AUXILIOS", "OTRO"] as const;

export async function addMapPoint(facilityId: string, kind: (typeof POINT_KINDS)[number], label: string, x: number, y: number) {
  const u = await requirePermission("facilities.manage", { action: true });
  const f = await staffFacility(u, facilityId);
  const d = z.object({ kind: z.enum(POINT_KINDS), label: z.string().trim().min(1).max(80), x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).parse({ kind, label, x, y });
  await db.mapPoint.create({ data: { facilityId: f.id, kind: d.kind, label: d.label, mapX: d.x, mapY: d.y } });
  await audit(u.id, "facility.point_add", "Facility", f.id, d);
  revalidatePath("/admin/reservas/mapa");
}

export async function removeMapPoint(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const p = await db.mapPoint.findUniqueOrThrow({ where: { id } });
    await staffFacility(u, p.facilityId);
    await db.mapPoint.delete({ where: { id } });
    revalidatePath("/admin/reservas/mapa");
    return "Eliminado";
  });
}

export async function saveFacilityLocation(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const d = z.object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      address: optStr,
    }).parse(Object.fromEntries(fd.entries()));
    await db.facility.update({ where: { id: f.id }, data: { lat: d.lat, lng: d.lng, address: d.address ?? null } });
    revalidatePath("/admin/reservas/mapa");
  });
}

// ───────────────────── Rampa del Náutico ─────────────────────
const rampSchema = z.object({
  date: z.string(),
  startTime: z.preprocess((v) => (v === "" || v == null ? undefined : v), time.optional()),
  contactName: reqStr(120),
  contactPhone: reqStr(40),
  contactEmail: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().email("Email inválido").optional()),
  contactDni: dni,
  operation: z.enum(["BOTADO", "VARADO"]),
  boatName: reqStr(80),
  registration: reqStr(40),
  length: reqStr(20),
  beam: reqStr(20),
  vehicle: z.enum(["AUTO", "CAMIONETA", "TRACCION_SIMPLE", "DOBLE_TRACCION"]),
  people: z.coerce.number().int().min(1, "Al menos 1 persona").max(20),
  notes: optStr,
});

function parseRampForm(fd: FormData) {
  if (String(fd.get("website") ?? "")) throw new UserError("Solicitud inválida");
  const d = rampSchema.parse(Object.fromEntries(fd.entries()));
  return {
    day: parseDay(d.date), startTime: d.startTime ?? null,
    contactName: d.contactName, contactPhone: d.contactPhone, contactEmail: d.contactEmail ?? null, contactDni: d.contactDni,
    details: { operation: d.operation, boatName: d.boatName, registration: d.registration, length: d.length, beam: d.beam, vehicle: d.vehicle, people: d.people },
    acceptRules: fd.get("acceptRules") === "on", notes: d.notes ?? null,
  };
}

/** Solicitud de rampa: web pública, portal del socio o staff (mismo formulario) */
export async function requestRamp(_: ActionState, fd: FormData) {
  let dest: string | null = null;
  const r = await run(async () => {
    const input = parseRampForm(fd);
    const u = await getCurrentUser();
    const staff = !!u && hasPerm(u, "bookings.manage");
    const isMember = !!u?.memberId && u.role.key === "SOCIO";
    if (staff) {
      const f = await db.facility.findFirstOrThrow({ where: { kind: "RAMP" } });
      assertActivityInScope(u!, f.activityId);
    }
    const { booking, token } = await createRampRequest(input, {
      channel: staff ? "BACKOFFICE" : isMember ? "PORTAL_SOCIO" : "WEB_PUBLICA",
      memberId: isMember ? u!.memberId : null, userId: u?.id ?? null, ip: await clientIp(), staffOverride: staff,
    });
    await audit(u?.id ?? null, "booking.ramp_request", "Booking", booking.id, { code: booking.code });
    dest = staff ? `/admin/reservas/${booking.id}` : isMember ? `/socios/reservas/${booking.code}` : `/reservas/estado/${booking.code}?t=${token}`;
  });
  if (dest) redirect(dest);
  return r;
}

/** El club confirma (o reasigna) el turno → queda pendiente de pago */
export async function confirmRampSlot(bookingId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    if (b.facility.kind !== "RAMP") throw new UserError("No es una reserva de rampa");
    if (!["REQUESTED", "PENDING_PAYMENT", "CONFIRMED"].includes(b.status)) throw new UserError("La reserva no admite cambios de turno");
    const s = readRampSettings(b.facility.settings);
    const day = fd.get("date") ? parseDay(String(fd.get("date"))) : b.checkIn;
    const start = time.parse(fd.get("startTime"));
    if (!isValidSlot(start, s)) throw new UserError("Turno fuera del horario de la rampa");
    const end = addMinutes(start, s.slotMinutes);
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${b.facilityId}))`;
      const busy = await rampBusy(b.facilityId, day, tx, b.id);
      if (busy.some((x) => timesOverlap(x, { startTime: start, endTime: end }))) throw new UserError(`El turno ${start} ya está ocupado`);
      const toPending = b.status === "REQUESTED";
      const holdTo = new Date(Math.min(Date.now() + 48 * 3600000, day.getTime() + 3 * 3600000 + Number(start.slice(0, 2)) * 3600000));
      await tx.booking.update({
        where: { id: b.id },
        data: {
          checkIn: day, checkOut: new Date(day.getTime() + 86400000), startTime: start, endTime: end,
          ...(toPending ? (Number(b.total) <= Number(b.paid) ? { status: "CONFIRMED", holdExpiresAt: null } : { status: "PENDING_PAYMENT", holdExpiresAt: holdTo }) : {}),
        },
      });
    });
    await audit(u.id, "booking.ramp_confirm", "Booking", b.id, { date: day.toISOString().slice(0, 10), start });
    touch(b);
    return b.status === "REQUESTED" ? "Turno confirmado: queda pendiente de pago" : "Turno reasignado";
  });
}

/** Excedente: cada turno adicional (de slotMinutes) se cobra igual que una maniobra */
export async function addRampExtra(bookingId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("payments.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    if (b.facility.kind !== "RAMP") throw new UserError("No es una reserva de rampa");
    if (!["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(b.status)) throw new UserError("Sólo sobre maniobras confirmadas");
    const n = z.coerce.number().int().min(1).max(10).parse(fd.get("blocks"));
    const first = await db.bookingLine.findFirst({ where: { bookingId: b.id }, orderBy: { id: "asc" } });
    const unit = Number(first?.unitPrice ?? 0);
    const s = readRampSettings(b.facility.settings);
    await db.$transaction([
      db.bookingLine.create({ data: { bookingId: b.id, description: `Excedente de maniobra (${n} × ${s.slotMinutes} min)`, quantity: n, unitPrice: unit, subtotal: unit * n } }),
      db.booking.update({ where: { id: b.id }, data: { total: { increment: unit * n } } }),
    ]);
    await audit(u.id, "booking.ramp_extra", "Booking", b.id, { blocks: n });
    touch(b);
    return "Excedente cargado: registrá el cobro";
  });
}

export async function setInsurance(bookingId: string, ok: boolean, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const b = await staffBooking(u, bookingId);
    await db.booking.update({ where: { id: b.id }, data: { insuranceOk: ok } });
    await audit(u.id, ok ? "booking.insurance_ok" : "booking.insurance_undo", "Booking", b.id);
    touch(b);
    return ok ? "Seguro validado" : "Seguro marcado como pendiente";
  });
}

export async function saveRampConfig(facilityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await staffFacility(u, facilityId);
    const d = z.object({
      openTime: time, closeTime: time,
      slotMinutes: z.coerce.number().int().min(10).max(240),
      minLeadHours: z.coerce.number().int().min(0).max(720),
      confirmHours: z.coerce.number().int().min(1).max(720),
      publicBooking: checkbox, active: checkbox,
      infoText: optStr, rulesText: optStr, paymentInfo: optStr,
    }).parse(Object.fromEntries(fd.entries()));
    if (d.closeTime <= d.openTime) throw new UserError("El cierre debe ser posterior a la apertura");
    const rulesChanged = (d.rulesText ?? null) !== f.rulesText;
    await db.facility.update({
      where: { id: f.id },
      data: {
        publicBooking: d.publicBooking, active: d.active, infoText: d.infoText ?? null, rulesText: d.rulesText ?? null, paymentInfo: d.paymentInfo ?? null,
        settings: { openTime: d.openTime, closeTime: d.closeTime, slotMinutes: d.slotMinutes, minLeadHours: d.minLeadHours, confirmHours: d.confirmHours },
        ...(rulesChanged ? { rulesVersion: { increment: 1 } } : {}),
      },
    });
    await audit(u.id, "facility.update", "Facility", f.id, { rulesChanged });
    revalidatePath("/admin/reservas/configuracion");
  });
}
