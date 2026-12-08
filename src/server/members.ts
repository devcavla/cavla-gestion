"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, requireUser, hasPerm } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, actionError, UserError, type ActionState } from "@/lib/action";
import { obj, optDate, optStr, reqStr } from "@/lib/form";
import { parseBulk } from "@/lib/bulk-members";
import { assertActivityInScope } from "@/lib/scope";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

const schema = z.object({
  number: z.coerce.number().int().positive(),
  firstName: reqStr(),
  lastName: reqStr(),
  dni: z.string().trim().regex(/^\d{6,9}$/, "DNI sólo números"),
  email: optStr,
  phone: optStr,
  birthDate: optDate,
  category: reqStr(),
  status: z.enum(["ACTIVO", "MOROSO", "SUSPENDIDO", "BAJA"]),
  holderNumber: optStr,
  notes: optStr,
});

export async function saveMember(id: string | null, _: ActionState, fd: FormData) {
  let newId: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("members.manage", { action: true });
    const { holderNumber, ...d } = schema.parse(obj(fd));
    let holderId: string | null = null;
    if (holderNumber) {
      const h = await db.member.findUnique({ where: { number: Number(holderNumber) } });
      if (!h) throw new UserError(`No existe el socio titular nº ${holderNumber}`);
      if (h.id === id) throw new UserError("Un socio no puede ser su propio titular");
      if (h.holderId) throw new UserError("El titular indicado es adherente de otro grupo familiar");
      holderId = h.id;
    }
    const data = { ...d, email: d.email ?? null, phone: d.phone ?? null, birthDate: d.birthDate ?? null, notes: d.notes ?? null, holderId };
    if (id) {
      await db.member.update({ where: { id }, data });
      await audit(u.id, "member.update", "Member", id, { status: d.status });
      revalidatePath(`/admin/socios/${id}`);
    } else {
      const m = await db.member.create({ data });
      await audit(u.id, "member.create", "Member", m.id);
      newId = m.id;
    }
  });
  if (newId) redirect(`/admin/socios/${newId}`);
  return r;
}

/** Foto del socio para su credencial. La carga secretaría desde la ficha. */
export async function uploadMemberPhoto(memberId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("members.manage", { action: true });
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí una foto");
    if (file.size > MAX_FILE_BYTES) throw new UserError("La foto no puede superar los 10 MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniff(bytes);
    if (!type?.startsWith("image/")) throw new UserError("Subí una imagen JPG, PNG o WEBP");

    const m = await db.member.findUniqueOrThrow({ where: { id: memberId } });
    const key = await putObject("memberphoto", memberId, file.name, type, bytes);
    const fo = await db.fileObject.create({
      data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "MemberPhoto", entityId: memberId, category: "Foto", uploadedById: u.id },
    });
    await db.member.update({ where: { id: memberId }, data: { photoFileId: fo.id } });
    // La foto anterior se reemplaza: no tiene sentido guardarla
    if (m.photoFileId) {
      const old = await db.fileObject.findUnique({ where: { id: m.photoFileId } });
      if (old) {
        await deleteObject(old.key).catch(() => {});
        await db.fileObject.delete({ where: { id: old.id } }).catch(() => {});
      }
    }
    await audit(u.id, "member.photo_upload", "Member", memberId);
    revalidatePath(`/admin/socios/${memberId}`);
    revalidatePath("/socios/credencial");
    return "Foto actualizada";
  });
}

export async function deleteMemberPhoto(memberId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("members.manage", { action: true });
    const m = await db.member.findUniqueOrThrow({ where: { id: memberId } });
    if (!m.photoFileId) throw new UserError("El socio no tiene foto cargada");
    const fo = await db.fileObject.findUnique({ where: { id: m.photoFileId } });
    await db.member.update({ where: { id: memberId }, data: { photoFileId: null } });
    if (fo) {
      await deleteObject(fo.key).catch(() => {});
      await db.fileObject.delete({ where: { id: fo.id } }).catch(() => {});
    }
    await audit(u.id, "member.photo_delete", "Member", memberId);
    revalidatePath(`/admin/socios/${memberId}`);
    revalidatePath("/socios/credencial");
    return "Foto eliminada";
  });
}

// ───────────────────────── Alta masiva desde planilla ─────────────────────────

export type BulkRowResult = { line: number; name: string; dni: string; state: "nueva" | "existente" | "error"; detail: string; number?: number };
export type BulkState = { error?: string; ok?: string; rows?: BulkRowResult[]; done?: boolean } | undefined;

/**
 * Alta masiva de socios con lo que se pega desde una planilla.
 * Sin confirmar devuelve la vista previa: nunca escribe sin que alguien la revise.
 * Opcionalmente inscribe a todos en un grupo (así se carga la lista de una colonia de una vez).
 */
export async function bulkMembers(_: BulkState, fd: FormData): Promise<BulkState> {
  try {
    const u = await requirePermission("members.manage", { action: true });
    const confirm = fd.get("confirm") === "on";
    const category = reqStr().parse(fd.get("category"));
    const groupId = optStr.parse(fd.get("groupId")) ?? null;
    const holderNumber = optStr.parse(fd.get("holderNumber")) ?? null;

    const parsed = parseBulk(String(fd.get("rows") ?? ""));
    if (parsed.length === 0) throw new UserError("Pegá al menos una fila de la planilla");
    if (parsed.length > 300) throw new UserError(`Son ${parsed.length} filas: hacelo en tandas de hasta 300`);

    let holderId: string | null = null;
    if (holderNumber) {
      const h = await db.member.findUnique({ where: { number: Number(holderNumber) } });
      if (!h) throw new UserError(`No existe el socio titular nº ${holderNumber}`);
      if (h.holderId) throw new UserError(`El socio nº ${holderNumber} es adherente de otro grupo familiar`);
      holderId = h.id;
    }

    const group = groupId
      ? await db.activityGroup.findUnique({ where: { id: groupId }, include: { activity: true, _count: { select: { enrollments: true } } } })
      : null;
    if (groupId) {
      if (!hasPerm(u, "schedules.manage")) throw new UserError("No tenés permiso para inscribir en grupos");
      if (!group) throw new UserError("El grupo elegido no existe");
      assertActivityInScope(u, group.activityId);
    }

    const dnis = parsed.filter((r) => !r.error).map((r) => r.dni);
    const existing = await db.member.findMany({ where: { dni: { in: dnis } } });
    const byDni = new Map(existing.map((m) => [m.dni, m]));
    const enrolledIds = group
      ? new Set((await db.enrollment.findMany({ where: { groupId: group.id, memberId: { in: existing.map((m) => m.id) } }, select: { memberId: true } })).map((e) => e.memberId))
      : new Set<string>();
    let next = ((await db.member.aggregate({ _max: { number: true } }))._max.number ?? 0) + 1;

    const rows: BulkRowResult[] = [];
    const toCreate: { number: number; firstName: string; lastName: string; dni: string; birthDate: Date | null; email: string | null; phone: string | null }[] = [];
    for (const r of parsed) {
      const name = `${r.lastName}, ${r.firstName}`;
      if (r.error) {
        rows.push({ line: r.line, name, dni: r.dni, state: "error", detail: r.error });
      } else if (byDni.has(r.dni)) {
        const prev = byDni.get(r.dni)!;
        const already = enrolledIds.has(prev.id);
        rows.push({
          line: r.line, name: `${prev.lastName}, ${prev.firstName}`, dni: r.dni, state: "existente", number: prev.number,
          detail: `Ya tiene ficha (nº ${prev.number})${group ? (already ? ", y ya estaba en el grupo" : ", se inscribe en el grupo") : ", no se toca"}`,
        });
      } else {
        const number = next++;
        toCreate.push({ number, firstName: r.firstName, lastName: r.lastName, dni: r.dni, birthDate: r.birthDate, email: r.email, phone: r.phone });
        rows.push({ line: r.line, name, dni: r.dni, state: "nueva", number, detail: `Ficha nueva con el nº ${number}` });
      }
    }

    const nNew = toCreate.length;
    const nErr = rows.filter((r) => r.state === "error").length;
    const toEnroll = group ? nNew + existing.filter((m) => !enrolledIds.has(m.id)).length : 0;
    if (group?.capacity && group._count.enrollments + toEnroll > group.capacity) {
      throw new UserError(`No entran: ${group.name} tiene cupo ${group.capacity}, hay ${group._count.enrollments} inscriptos y querés sumar ${toEnroll}`);
    }
    const resumen = `${nNew} ficha${nNew === 1 ? "" : "s"} nueva${nNew === 1 ? "" : "s"}, ${rows.filter((r) => r.state === "existente").length} ya existente${rows.filter((r) => r.state === "existente").length === 1 ? "" : "s"}${nErr ? `, ${nErr} con problemas (esas no se cargan)` : ""}${group ? ` · ${toEnroll} a inscribir en ${group.name}` : ""}`;

    if (!confirm) return { rows, ok: `Vista previa: ${resumen}. Revisá y confirmá.` };
    if (nNew === 0 && toEnroll === 0) throw new UserError("No hay nada para cargar");

    if (nNew > 0) await db.member.createMany({ data: toCreate.map((m) => ({ ...m, category, status: "ACTIVO" as const, holderId })) });
    let enrolled = 0;
    if (group) {
      const ids = await db.member.findMany({ where: { dni: { in: dnis } }, select: { id: true } });
      const r = await db.enrollment.createMany({ data: ids.map((m) => ({ groupId: group.id, memberId: m.id })), skipDuplicates: true });
      enrolled = r.count;
      revalidatePath(`/admin/horarios/${group.id}`);
      revalidatePath(`/admin/horarios/${group.id}/asistencia`);
      revalidatePath(`/admin/actividades/${group.activityId}`);
    }
    await audit(u.id, "member.bulk_create", "Member", group?.id ?? "masivo", { created: nNew, enrolled, category, groupId, holderNumber });
    revalidatePath("/admin/socios");
    return { rows, done: true, ok: `Listo: ${nNew} ficha${nNew === 1 ? "" : "s"} creada${nNew === 1 ? "" : "s"}${group ? ` y ${enrolled} inscripto${enrolled === 1 ? "" : "s"} en ${group.name}` : ""}.${nErr ? ` Quedaron ${nErr} fila${nErr === 1 ? "" : "s"} con problemas sin cargar.` : ""}` };
  } catch (e) {
    return actionError(e);
  }
}

/** El socio corrige sus datos de contacto desde su perfil. Nombre, DNI y categoría los maneja secretaría. */
export async function updateMyProfile(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    if (!u.memberId) throw new UserError("Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.");
    const d = z.object({ email: optStr, phone: optStr, emergencyContact: optStr, healthNotes: optStr }).parse(obj(fd));
    if (d.email && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(d.email)) throw new UserError("Revisá el email");
    await db.member.update({
      where: { id: u.memberId },
      data: { email: d.email ?? null, phone: d.phone ?? null, emergencyContact: d.emergencyContact ?? null, healthNotes: d.healthNotes ?? null },
    });
    await audit(u.id, "member.self_update", "Member", u.memberId);
    revalidatePath("/socios/perfil");
    return "Datos actualizados";
  });
}
