"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, reqStr, checkbox } from "@/lib/form";

const schema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9-]{0,9}$/, "Código: letras, números y guiones (ej. C1, ESQ-2)"),
  title: reqStr(160),
  description: optStr,
  activityId: optStr,
  parentId: optStr,
  status: z.enum(["PROPUESTO", "EN_CURSO", "LOGRADO", "PAUSADO", "CANCELADO"]),
  horizon: optStr,
  metric: optStr,
  order: optInt,
  active: checkbox,
});

/**
 * Alta y edición de un objetivo. La regla que sostiene todo el tablero:
 * un objetivo de área SIEMPRE cuelga de un objetivo general del club.
 */
export async function saveObjective(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = schema.parse(obj(fd));
    const activityId = d.activityId ?? null;
    const parentId = d.parentId ?? null;

    if (activityId) assertActivityInScope(u, activityId);
    else assertActivityInScope(u, null); // los objetivos del club no los toca un usuario limitado a áreas

    if (activityId && !parentId) throw new UserError("Elegí a qué objetivo del club se alinea: ningún objetivo de área queda suelto");
    if (!activityId && parentId) throw new UserError("Un objetivo general del club no cuelga de otro");
    if (parentId) {
      if (parentId === id) throw new UserError("Un objetivo no puede alinearse consigo mismo");
      const parent = await db.objective.findUnique({ where: { id: parentId } });
      if (!parent) throw new UserError("El objetivo del club elegido no existe");
      if (parent.activityId) throw new UserError("Sólo se puede alinear a un objetivo general del club");
    }

    const data = {
      code: d.code, title: d.title, description: d.description ?? null, activityId, parentId,
      status: d.status, horizon: d.horizon ?? null, metric: d.metric ?? null, order: d.order ?? 0, active: d.active,
    };

    const dup = await db.objective.findUnique({ where: { code: d.code } });
    if (dup && dup.id !== id) throw new UserError(`Ya hay un objetivo con el código ${d.code}`);

    if (id) {
      const prev = await db.objective.findUniqueOrThrow({ where: { id } });
      if (!prev.activityId && activityId && (await db.objective.count({ where: { parentId: id } })) > 0) {
        throw new UserError("Este objetivo tiene objetivos de área alineados: no puede pasar a ser de un área");
      }
      await db.objective.update({ where: { id }, data });
      await audit(u.id, "objective.update", "Objective", id, { code: d.code, status: d.status });
    } else {
      const o = await db.objective.create({ data });
      await audit(u.id, "objective.create", "Objective", o.id, { code: d.code });
    }

    revalidatePath("/admin/objetivos");
    if (activityId) revalidatePath(`/admin/actividades/${activityId}`);
    return "Guardado";
  });
}

export async function deleteObjective(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const o = await db.objective.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { children: true, updates: true, events: true } } },
    });
    if (o.activityId) assertActivityInScope(u, o.activityId);
    else assertActivityInScope(u, null);

    if (o._count.children > 0) throw new UserError(`${o.code} tiene ${o._count.children} objetivo(s) de área alineados: cambialos de objetivo antes de borrarlo`);
    if (o._count.updates + o._count.events > 0) {
      throw new UserError(`${o.code} tiene ${o._count.updates + o._count.events} avance(s)/evento(s) asociados. Marcalo como Cancelado para conservar la historia`);
    }

    await db.objective.delete({ where: { id } });
    await audit(u.id, "objective.delete", "Objective", id, { code: o.code, title: o.title });
    revalidatePath("/admin/objetivos");
    if (o.activityId) revalidatePath(`/admin/actividades/${o.activityId}`);
    return "Objetivo eliminado";
  });
}
