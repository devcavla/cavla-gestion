"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, optDate, reqStr, checkbox, lines, LIMITS } from "@/lib/form";
import { familyIds } from "@/lib/family";
import { scholarshipState } from "@/lib/scholarships";
import { arDay } from "@/lib/booking/rules";

const schema = z.object({
  title: reqStr(160),
  summary: optStr,
  policy: z.string().trim().min(20, "Escribí la política de becas").max(LIMITS.doc, `La política no puede pasar de ${LIMITS.doc} caracteres`),
  activityId: optStr,
  season: optStr,
  openFrom: optDate,
  openTo: optDate,
  slots: optInt,
  published: checkbox,
});

/** Convocatoria de becas: la política y el período. La define la comisión. */
export async function saveScholarship(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("scholarships.manage", { action: true });
    const d = schema.parse(obj(fd));
    if (d.openFrom && d.openTo && d.openTo < d.openFrom) throw new UserError("El cierre tiene que ser posterior a la apertura");
    const data = {
      title: d.title, summary: d.summary ?? null, policy: d.policy,
      requirements: lines(fd.get("requirements")),
      activityId: d.activityId ?? null, season: d.season ?? null,
      openFrom: d.openFrom ?? null, openTo: d.openTo ?? null, slots: d.slots ?? null, published: d.published,
    };
    const s = id ? await db.scholarship.update({ where: { id }, data }) : await db.scholarship.create({ data });
    await audit(u.id, id ? "scholarship.update" : "scholarship.create", "Scholarship", s.id, { title: d.title, published: d.published });
    revalidatePath("/admin/becas");
    revalidatePath("/socios/becas");
    return "Convocatoria guardada";
  });
}

export async function deleteScholarship(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("scholarships.manage", { action: true });
    const s = await db.scholarship.findUniqueOrThrow({ where: { id }, include: { _count: { select: { applications: true } } } });
    if (s._count.applications > 0) throw new UserError(`Tiene ${s._count.applications} solicitudes: despublicala en vez de borrarla, así queda el historial`);
    await db.scholarship.delete({ where: { id } });
    await audit(u.id, "scholarship.delete", "Scholarship", id, { title: s.title });
    revalidatePath("/admin/becas");
    revalidatePath("/socios/becas");
    return "Convocatoria eliminada";
  });
}

/** El socio se postula, para sí o para alguien de su grupo familiar. */
export async function applyScholarship(scholarshipId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new UserError("Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.");
    const s = await db.scholarship.findUnique({ where: { id: scholarshipId } });
    if (!s) throw new UserError("Esa convocatoria no existe");
    const w = scholarshipState(s, arDay(new Date()));
    if (w.state === "SIN_PORTAL") throw new UserError("Esta convocatoria todavía no está abierta");
    if (!w.open) throw new UserError(w.label);

    const memberId = optStr.parse(fd.get("memberId")) ?? u.memberId;
    if (!(await familyIds(u.memberId)).has(memberId)) throw new UserError("Sólo podés pedir la beca para vos o para tu grupo familiar");
    const m = await db.member.findUniqueOrThrow({ where: { id: memberId }, select: { firstName: true, status: true } });
    if (m.status === "BAJA") throw new UserError("Esa ficha está dada de baja. Consultá en secretaría.");

    const reason = z.string().trim().min(20, "Contanos en unas líneas por qué la pedís").max(LIMITS.text, `Máximo ${LIMITS.text} caracteres`).parse(fd.get("reason"));
    const situation = optStr.parse(fd.get("situation")) ?? null;
    const groupId = optStr.parse(fd.get("groupId")) ?? null;
    if (groupId && !(await db.activityGroup.findUnique({ where: { id: groupId } }))) throw new UserError("La actividad elegida no existe");

    const prev = await db.scholarshipApplication.findUnique({ where: { scholarshipId_memberId: { scholarshipId, memberId } } });
    if (prev && prev.status !== "CANCELADA") throw new UserError(`Ya hay una solicitud presentada para ${m.firstName} en esta convocatoria`);

    if (prev) {
      await db.scholarshipApplication.update({ where: { id: prev.id }, data: { status: "PENDIENTE", reason, situation, groupId, requestedById: u.id, decidedAt: null, percent: null, notes: null } });
    } else {
      await db.scholarshipApplication.create({ data: { scholarshipId, memberId, reason, situation, groupId, requestedById: u.id } });
    }
    await audit(u.id, "scholarship.apply", "Scholarship", scholarshipId, { memberId });
    revalidatePath("/socios/becas");
    revalidatePath("/admin/becas");
    return `Listo: presentamos la solicitud de ${m.firstName}. La comisión la evalúa y te avisa.`;
  });
}

/** El socio da de baja su propia solicitud mientras no esté resuelta. */
export async function cancelMyApplication(id: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new Error("No autorizado");
    const a = await db.scholarshipApplication.findUniqueOrThrow({ where: { id } });
    if (!(await familyIds(u.memberId)).has(a.memberId)) throw new Error("No autorizado");
    if (a.status === "OTORGADA" || a.status === "RECHAZADA") throw new UserError("Esa solicitud ya está resuelta: hablá con secretaría");
    await db.scholarshipApplication.update({ where: { id }, data: { status: "CANCELADA" } });
    await audit(u.id, "scholarship.cancel", "Scholarship", a.scholarshipId, { memberId: a.memberId });
    revalidatePath("/socios/becas");
    revalidatePath("/admin/becas");
    return "Solicitud cancelada";
  });
}

/** La comisión resuelve: otorga (con porcentaje), rechaza o la deja en evaluación. */
export async function decideApplication(id: string, status: "EN_EVALUACION" | "OTORGADA" | "RECHAZADA", _: ActionState, fd?: FormData) {
  return run(async () => {
    const u = await requirePermission("scholarships.manage", { action: true });
    const a = await db.scholarshipApplication.findUniqueOrThrow({ where: { id }, include: { member: { select: { firstName: true, lastName: true } } } });
    const percent = optInt.parse(fd?.get("percent"));
    if (status === "OTORGADA" && (percent == null || percent < 1 || percent > 100)) throw new UserError("Indicá qué porcentaje se otorga (1 a 100)");
    await db.scholarshipApplication.update({
      where: { id },
      data: {
        status,
        percent: status === "OTORGADA" ? percent : null,
        notes: optStr.parse(fd?.get("notes")) ?? a.notes,
        decidedAt: status === "EN_EVALUACION" ? null : new Date(),
        decidedById: u.id,
      },
    });
    await audit(u.id, "scholarship.decide", "Scholarship", a.scholarshipId, { applicationId: id, status, percent });
    revalidatePath("/admin/becas");
    revalidatePath("/socios/becas");
    return `${a.member.firstName} ${a.member.lastName}: ${status === "OTORGADA" ? `beca otorgada (${percent}%)` : status === "RECHAZADA" ? "solicitud no otorgada" : "pasa a evaluación"}`;
  });
}
