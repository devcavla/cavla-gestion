"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, requirePermission } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr, optDate, reqStr } from "@/lib/form";
import { age } from "@/lib/dates";
import { familyIds } from "@/lib/family";
import { enrollState } from "@/lib/enrollment";
import { arDay } from "@/lib/booking/rules";

const nuevo = z.object({
  firstName: optStr,
  lastName: optStr,
  dni: optStr,
  birthDate: optDate,
});

/**
 * El socio se anota (o anota a alguien de su grupo familiar) en un grupo abierto.
 * Queda PENDIENTE: la confirma secretaría. Si el chico todavía no tiene ficha, se crea
 * como adherente del grupo familiar y queda anotada para que secretaría la revise.
 */
export async function requestEnrollment(groupId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new UserError("Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.");

    const g = await db.activityGroup.findUnique({ where: { id: groupId }, include: { activity: { select: { name: true } } } });
    if (!g) throw new UserError("Ese grupo no está disponible");
    const w = enrollState(g, arDay(new Date()));
    if (w.state === "SIN_PORTAL") throw new UserError("Este grupo no toma inscripciones por el portal: escribile a secretaría");
    if (!w.open) throw new UserError(w.label);

    const emergency = optStr.parse(fd.get("emergencyContact")) ?? null;
    const health = optStr.parse(fd.get("healthNotes")) ?? null;
    const note = optStr.parse(fd.get("note")) ?? null;
    const mine = await familyIds(u.memberId);

    // 1. A quién se anota. Si es alguien nuevo, todavía no se crea nada: primero se valida.
    const sel = { id: true, firstName: true, lastName: true, birthDate: true, status: true, emergencyContact: true, healthNotes: true } as const;
    type Target = { id: string | null; firstName: string; lastName: string; birthDate: Date | null; status: string; emergencyContact: string | null; healthNotes: string | null; dni?: string };
    let target: Target;

    const elegido = optStr.parse(fd.get("memberId")) ?? null;
    let guardarFecha = false;
    if (elegido) {
      if (!mine.has(elegido)) throw new UserError("Sólo podés anotarte vos o a tu grupo familiar");
      target = await db.member.findUniqueOrThrow({ where: { id: elegido }, select: sel });
      // Si la ficha no tiene fecha de nacimiento, el socio puede completarla al anotarse
      if (!target.birthDate) {
        const fecha = optDate.parse(fd.get("birthDate"));
        if (fecha) {
          if (fecha > new Date()) throw new UserError("Revisá la fecha de nacimiento: es posterior a hoy");
          target.birthDate = fecha;
          guardarFecha = true;
        }
      }
    } else {
      const d = nuevo.parse({ firstName: fd.get("firstName"), lastName: fd.get("lastName"), dni: fd.get("dni"), birthDate: fd.get("birthDate") });
      if (!d.firstName || !d.lastName || !d.dni) throw new UserError("Elegí a quién anotás, o completá nombre, apellido y DNI de la persona nueva");
      const dni = reqStr(9).parse(d.dni).replace(/\D/g, "");
      if (!/^\d{6,9}$/.test(dni)) throw new UserError("El DNI tiene que ser de 6 a 9 números");
      if (d.birthDate && d.birthDate > new Date()) throw new UserError("Revisá la fecha de nacimiento: es posterior a hoy");

      const existente = await db.member.findUnique({ where: { dni }, select: sel });
      if (existente) {
        if (!mine.has(existente.id)) throw new UserError(`Ya existe una ficha con el DNI ${dni}. Pedile a secretaría que la vincule a tu grupo familiar.`);
        target = existente;
      } else {
        target = { id: null, firstName: d.firstName, lastName: d.lastName, dni, birthDate: d.birthDate ?? null, status: "ACTIVO", emergencyContact: null, healthNotes: null };
      }
    }

    // 2. Validaciones, antes de escribir nada
    if (target.status !== "ACTIVO") throw new UserError(`La ficha de ${target.firstName} figura como ${target.status}. Consultá en secretaría antes de anotarte.`);

    if (g.ageMin != null || g.ageMax != null) {
      const rango = g.ageMin != null && g.ageMax != null ? `de ${g.ageMin} a ${g.ageMax} años`
        : g.ageMin != null ? `a partir de los ${g.ageMin} años` : `hasta los ${g.ageMax} años`;
      if (!target.birthDate) throw new UserError(`${g.name} es ${rango} y no tenemos la fecha de nacimiento de ${target.firstName}. Cargala acá o pedile a secretaría que la complete.`);
      const edad = age(target.birthDate);
      if ((g.ageMin != null && edad < g.ageMin) || (g.ageMax != null && edad > g.ageMax)) {
        throw new UserError(`${g.name} es ${rango} y ${target.firstName} tiene ${edad}. Si es un caso especial, escribile a secretaría.`);
      }
    }

    if (!emergency && !target.emergencyContact) throw new UserError(`Dejanos un contacto de emergencia para ${target.firstName} (nombre y teléfono)`);

    if (target.id) {
      const prev = await db.enrollment.findUnique({ where: { groupId_memberId: { groupId, memberId: target.id } } });
      if (prev?.status === "CONFIRMADA") throw new UserError(`${target.firstName} ya está inscripto en ${g.name}`);
      if (prev?.status === "PENDIENTE") throw new UserError(`Ya pediste la inscripción de ${target.firstName}: está esperando la confirmación del club`);

      // Una sola vez por actividad: no se anota a dos grupos de la misma escuela
      const otro = await db.enrollment.findFirst({
        where: { memberId: target.id, status: { in: ["CONFIRMADA", "PENDIENTE"] }, groupId: { not: groupId }, group: { activityId: g.activityId } },
        include: { group: { select: { name: true } } },
      });
      if (otro) throw new UserError(`${target.firstName} ya está en ${otro.group.name}, de ${g.activity.name}. Para cambiarlo de grupo, hablá con secretaría.`);
    }

    if (g.capacity) {
      const taken = await db.enrollment.count({ where: { groupId, status: { in: ["CONFIRMADA", "PENDIENTE"] } } });
      if (taken >= g.capacity) throw new UserError("El grupo está completo. Escribinos y te avisamos si se libera un lugar.");
    }

    // 3. Recién ahora se escribe
    let memberId = target.id;
    if (!memberId) {
      const me = await db.member.findUniqueOrThrow({ where: { id: u.memberId }, select: { id: true, holderId: true, number: true } });
      const last = await db.member.aggregate({ _max: { number: true } });
      const m = await db.member.create({
        data: {
          number: (last._max.number ?? 0) + 1,
          firstName: target.firstName, lastName: target.lastName, dni: target.dni!,
          birthDate: target.birthDate, category: "Menor", status: "ACTIVO",
          emergencyContact: emergency, healthNotes: health,
          holderId: me.holderId ?? me.id,
          notes: `Alta pedida desde el portal por el socio nº ${me.number}. Revisar datos.`,
        },
      });
      memberId = m.id;
      await audit(u.id, "member.portal_create", "Member", m.id, { groupId, dni: target.dni });
    } else {
      // Lo que el profe necesita saber: se completa en la ficha si estaba vacío
      const data: { emergencyContact?: string; healthNotes?: string; birthDate?: Date } = {};
      if (emergency && !target.emergencyContact) data.emergencyContact = emergency;
      if (health && !target.healthNotes) data.healthNotes = health;
      if (guardarFecha && target.birthDate) data.birthDate = target.birthDate;
      if (Object.keys(data).length) await db.member.update({ where: { id: memberId }, data });
    }

    await db.enrollment.upsert({
      where: { groupId_memberId: { groupId, memberId } },
      create: { groupId, memberId, status: "PENDIENTE", note, requestedById: u.id },
      update: { status: "PENDIENTE", note, requestedById: u.id, decidedAt: null },
    });

    await audit(u.id, "enrollment.request", "ActivityGroup", groupId, { memberId });
    revalidatePath("/socios/actividades");
    revalidatePath("/socios");
    revalidatePath(`/admin/horarios/${groupId}`);
    return `Listo: pedimos el lugar de ${target.firstName} en ${g.name}. El club lo confirma y te avisa.`;
  });
}

/** El socio se baja de una inscripción que pidió y todavía no fue confirmada. */
export async function cancelMyRequest(enrollmentId: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new Error("No autorizado");
    const e = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    if (e.status !== "PENDIENTE") throw new UserError("Esa inscripción ya fue resuelta: hablá con secretaría");
    if (!(await familyIds(u.memberId)).has(e.memberId)) throw new Error("No autorizado");
    await db.enrollment.delete({ where: { id: enrollmentId } });
    await audit(u.id, "enrollment.request_cancel", "ActivityGroup", e.groupId, { memberId: e.memberId });
    revalidatePath("/socios/actividades");
    revalidatePath("/socios");
    return "Pedido cancelado";
  });
}

/** Secretaría confirma o rechaza lo que pidió el socio. */
export async function decideEnrollment(enrollmentId: string, ok: boolean, _: ActionState, fd?: FormData) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const e = await db.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      include: { group: { select: { id: true, name: true, activityId: true, capacity: true } }, member: { select: { firstName: true, lastName: true } } },
    });
    assertActivityInScope(u, e.group.activityId);
    if (e.status !== "PENDIENTE") throw new UserError("Esa inscripción ya estaba resuelta");

    if (ok && e.group.capacity) {
      const taken = await db.enrollment.count({ where: { groupId: e.groupId, status: "CONFIRMADA" } });
      if (taken >= e.group.capacity) throw new UserError("El grupo ya está completo");
    }

    await db.enrollment.update({
      where: { id: enrollmentId },
      data: { status: ok ? "CONFIRMADA" : "RECHAZADA", decidedAt: new Date(), note: optStr.parse(fd?.get("note")) ?? e.note },
    });
    await audit(u.id, ok ? "enrollment.approve" : "enrollment.reject", "ActivityGroup", e.groupId, { memberId: e.memberId });
    revalidatePath(`/admin/horarios/${e.groupId}`);
    revalidatePath(`/admin/actividades/${e.group.activityId}`);
    revalidatePath("/socios/actividades");
    revalidatePath("/socios");
    return `${e.member.firstName} ${e.member.lastName}: ${ok ? "inscripción confirmada" : "inscripción rechazada"}`;
  });
}
