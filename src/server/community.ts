"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, requireUser, hasPerm } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, optDate, reqStr, checkbox, lines } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

/** Sube una imagen opcional del formulario; devuelve el id del archivo o null */
async function optionalImage(fd: FormData, entity: string, entityId: string, userId: string) {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_FILE_BYTES) throw new UserError("La imagen no puede superar los 10 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type?.startsWith("image/")) throw new UserError("Subí una imagen JPG, PNG o WEBP");
  const key = await putObject(entity.toLowerCase(), entityId, file.name, type, bytes);
  const fo = await db.fileObject.create({
    data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity, entityId, category: "Imagen", uploadedById: userId },
  });
  return fo.id;
}

async function replaceImage(previousId: string | null, newId: string | null) {
  if (!newId || !previousId) return;
  const old = await db.fileObject.findUnique({ where: { id: previousId } });
  if (!old) return;
  await deleteObject(old.key).catch(() => {});
  await db.fileObject.delete({ where: { id: old.id } }).catch(() => {});
}

// ───────────────────────── Beneficios ─────────────────────────

const benefitSchema = z.object({
  business: reqStr(120),
  title: reqStr(120),
  description: optStr,
  category: optStr,
  howTo: optStr,
  address: optStr,
  phone: optStr,
  whatsapp: optStr,
  instagram: optStr,
  website: optStr,
  validFrom: optDate,
  validUntil: optDate,
  featured: checkbox,
  active: checkbox,
  order: optInt,
});

export async function saveBenefit(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = benefitSchema.parse(obj(fd));
    if (d.validFrom && d.validUntil && d.validUntil < d.validFrom) throw new UserError("La vigencia termina antes de empezar");
    const data = {
      ...d,
      description: d.description ?? null, category: d.category ?? null, howTo: d.howTo ?? null,
      address: d.address ?? null, phone: d.phone ?? null, whatsapp: d.whatsapp ?? null,
      instagram: d.instagram ?? null, website: d.website ?? null,
      validFrom: d.validFrom ?? null, validUntil: d.validUntil ?? null, order: d.order ?? 0,
    };
    const b = id ? await db.benefit.update({ where: { id }, data }) : await db.benefit.create({ data });
    const img = await optionalImage(fd, "Benefit", b.id, u.id);
    if (img) {
      await replaceImage(b.imageFileId, img);
      await db.benefit.update({ where: { id: b.id }, data: { imageFileId: img } });
    }
    await audit(u.id, id ? "benefit.update" : "benefit.create", "Benefit", b.id, { business: d.business });
    revalidatePath("/admin/beneficios");
    revalidatePath("/socios/beneficios");
    return "Beneficio guardado";
  });
}

export async function deleteBenefit(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const b = await db.benefit.findUniqueOrThrow({ where: { id } });
    if (b.imageFileId) await replaceImage(null, null);
    await db.benefit.delete({ where: { id } });
    await audit(u.id, "benefit.delete", "Benefit", id, { business: b.business });
    revalidatePath("/admin/beneficios");
    revalidatePath("/socios/beneficios");
    return "Beneficio eliminado";
  });
}

// ───────────────────────── Eventos ─────────────────────────

const eventSchema = z.object({
  title: reqStr(140),
  kind: z.enum(["ASAMBLEA", "EVENTO", "COMPETENCIA", "JORNADA_TRABAJO", "CAPACITACION", "OTRO"]),
  summary: optStr,
  description: optStr,
  startAt: z.string().min(1, "Indicá la fecha y hora"),
  endAt: optStr,
  location: optStr,
  activityId: optStr,
  facilityId: optStr,
  linkUrl: optStr,
  needsVolunteers: checkbox,
  volunteersNeeded: optInt,
  volunteerCall: optStr,
  published: checkbox,
});

const toDate = (v: string) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new UserError("Fecha y hora inválida");
  return d;
};

export async function saveEvent(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const d = eventSchema.parse(obj(fd));
    if (d.activityId) assertActivityInScope(u, d.activityId);
    const startAt = toDate(d.startAt);
    const endAt = d.endAt ? toDate(d.endAt) : null;
    if (endAt && endAt < startAt) throw new UserError("El evento termina antes de empezar");

    const data = {
      title: d.title, kind: d.kind, summary: d.summary ?? null, description: d.description ?? null,
      startAt, endAt, location: d.location ?? null, activityId: d.activityId ?? null,
      facilityId: d.facilityId ?? null, linkUrl: d.linkUrl ?? null,
      needsVolunteers: d.needsVolunteers, volunteersNeeded: d.volunteersNeeded ?? null,
      volunteerCall: d.volunteerCall ?? null, volunteerRoles: lines(fd.get("volunteerRoles")),
      published: d.published,
    };
    const ev = id
      ? await db.clubEvent.update({ where: { id }, data })
      : await db.clubEvent.create({ data: { ...data, createdById: u.id } });
    const img = await optionalImage(fd, "ClubEvent", ev.id, u.id);
    if (img) {
      await replaceImage(ev.imageFileId, img);
      await db.clubEvent.update({ where: { id: ev.id }, data: { imageFileId: img } });
    }
    await audit(u.id, id ? "event.update" : "event.create", "ClubEvent", ev.id, { title: d.title, published: d.published });
    revalidatePath("/admin/eventos");
    revalidatePath("/socios/eventos");
    return "Evento guardado";
  });
}

export async function deleteEvent(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const ev = await db.clubEvent.findUniqueOrThrow({ where: { id }, include: { _count: { select: { signups: true } } } });
    if (ev._count.signups > 0) throw new UserError("El evento ya tiene gente anotada: despublicalo en vez de borrarlo");
    await db.clubEvent.delete({ where: { id } });
    await audit(u.id, "event.delete", "ClubEvent", id, { title: ev.title });
    revalidatePath("/admin/eventos");
    revalidatePath("/socios/eventos");
    return "Evento eliminado";
  });
}

/** El socio se ofrece como voluntario desde su portal */
export async function joinEvent(eventId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    const ev = await db.clubEvent.findUniqueOrThrow({ where: { id: eventId }, include: { _count: { select: { signups: { where: { status: { not: "CANCELADO" } } } } } } });
    if (!ev.published) throw new UserError("El evento no está publicado");
    if (!ev.needsVolunteers) throw new UserError("Este evento no está buscando voluntarios");
    if (ev.startAt < new Date()) throw new UserError("El evento ya pasó");
    if (ev.volunteersNeeded && ev._count.signups >= ev.volunteersNeeded) throw new UserError("Ya se completaron los voluntarios. ¡Gracias!");

    const member = u.memberId ? await db.member.findUnique({ where: { id: u.memberId } }) : null;
    const name = member ? `${member.firstName} ${member.lastName}` : u.name;
    const existing = u.memberId ? await db.eventSignup.findUnique({ where: { eventId_memberId: { eventId, memberId: u.memberId } } }) : null;
    const data = { role: optStr.parse(fd.get("role")) ?? null, note: optStr.parse(fd.get("note")) ?? null, phone: optStr.parse(fd.get("phone")) ?? member?.phone ?? null };

    if (existing) await db.eventSignup.update({ where: { id: existing.id }, data: { ...data, status: "ANOTADO" } });
    else await db.eventSignup.create({ data: { eventId, memberId: u.memberId, name, ...data } });

    await audit(u.id, "event.signup", "ClubEvent", eventId, { name });
    revalidatePath("/socios/eventos");
    revalidatePath(`/admin/eventos/${eventId}`);
    return "¡Gracias! Quedaste anotado, el club se va a contactar.";
  });
}

export async function leaveEvent(eventId: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new Error("No autorizado");
    const s = await db.eventSignup.findUnique({ where: { eventId_memberId: { eventId, memberId: u.memberId } } });
    if (!s) throw new UserError("No estabas anotado");
    await db.eventSignup.update({ where: { id: s.id }, data: { status: "CANCELADO" } });
    await audit(u.id, "event.signup_cancel", "ClubEvent", eventId);
    revalidatePath("/socios/eventos");
    return "Te diste de baja del evento";
  });
}

/** El club confirma o da de baja a un voluntario */
export async function setSignupStatus(signupId: string, status: "CONFIRMADO" | "CANCELADO" | "ANOTADO", _: ActionState) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const s = await db.eventSignup.findUniqueOrThrow({ where: { id: signupId } });
    await db.eventSignup.update({ where: { id: signupId }, data: { status } });
    await audit(u.id, "event.signup_status", "ClubEvent", s.eventId, { signupId, status });
    revalidatePath(`/admin/eventos/${s.eventId}`);
    return "Actualizado";
  });
}

/** Enlace e información del sistema Brio (cuotas y pagos). El sistema no maneja dinero de socios. */
export async function saveBrioInfo(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const brioUrl = optStr.parse(fd.get("brioUrl")) ?? null;
    const brioNote = optStr.parse(fd.get("brioNote")) ?? null;
    if (brioUrl && !/^https?:\/\//.test(brioUrl)) throw new UserError("La dirección tiene que empezar con http:// o https://");
    await db.clubInfo.upsert({ where: { id: "club" }, create: { id: "club", brioUrl, brioNote }, update: { brioUrl, brioNote } });
    await audit(u.id, "club.brio_update", "ClubInfo", "club");
    revalidatePath("/admin/club");
    revalidatePath("/socios/pagos");
    return "Guardado";
  });
}

export async function canManageEvents() {
  const u = await requireUser();
  return hasPerm(u, "events.manage");
}
