"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, reqStr, checkbox } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";
import { parseDay } from "@/lib/dates";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

const schema = z.object({
  title: reqStr(140),
  summary: optStr,
  body: optStr,
  activityId: optStr,
  status: z.enum(["PLANIFICADO", "EN_CURSO", "TERMINADO"]),
  happenedAt: z.string().min(1, "Indicá la fecha"),
  order: optInt,
  published: checkbox,
  objectiveId: optStr,
  milestone: checkbox,
});

export async function saveUpdate(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const d = schema.parse(obj(fd));
    if (d.activityId) assertActivityInScope(u, d.activityId);
    const data = {
      title: d.title, summary: d.summary ?? null, body: d.body ?? null,
      activityId: d.activityId ?? null, status: d.status, happenedAt: parseDay(d.happenedAt),
      order: d.order ?? 0, published: d.published,
      objectiveId: d.objectiveId ?? null, milestone: d.milestone,
    };
    const up = id ? await db.clubUpdate.update({ where: { id }, data }) : await db.clubUpdate.create({ data: { ...data, createdById: u.id } });

    // Fotos: se pueden subir varias de una
    const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    let last = (await db.clubUpdatePhoto.findFirst({ where: { updateId: up.id }, orderBy: { order: "desc" } }))?.order ?? 0;
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) throw new UserError(`"${file.name}" supera los 10 MB`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniff(bytes);
      if (!type?.startsWith("image/")) throw new UserError(`"${file.name}" no es una imagen válida`);
      const key = await putObject("update", up.id, file.name, type, bytes);
      const fo = await db.fileObject.create({
        data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "ClubUpdate", entityId: up.id, category: "Imagen", uploadedById: u.id },
      });
      await db.clubUpdatePhoto.create({ data: { updateId: up.id, fileId: fo.id, order: ++last } });
    }

    await audit(u.id, id ? "update.update" : "update.create", "ClubUpdate", up.id, { title: d.title, fotos: files.length });
    revalidatePath("/admin/novedades");
    revalidatePath("/socios/novedades");
    revalidatePath("/admin/objetivos");
    if (data.activityId) revalidatePath(`/admin/actividades/${data.activityId}`);
    return files.length ? `Guardado · ${files.length} ${files.length === 1 ? "foto" : "fotos"}` : "Guardado";
  });
}

export async function deletePhoto(photoId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const p = await db.clubUpdatePhoto.findUniqueOrThrow({ where: { id: photoId } });
    const fo = await db.fileObject.findUnique({ where: { id: p.fileId } });
    if (fo) {
      await deleteObject(fo.key).catch(() => {});
      await db.fileObject.delete({ where: { id: fo.id } }).catch(() => {});
    }
    await db.clubUpdatePhoto.delete({ where: { id: photoId } });
    await audit(u.id, "update.photo_delete", "ClubUpdate", p.updateId);
    revalidatePath("/admin/novedades");
    revalidatePath("/socios/novedades");
    return "Foto eliminada";
  });
}

export async function setPhotoCaption(photoId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    await requirePermission("events.manage", { action: true });
    await db.clubUpdatePhoto.update({
      where: { id: photoId },
      data: { caption: optStr.parse(fd.get("caption")) ?? null, order: optInt.parse(fd.get("order")) ?? 0 },
    });
    revalidatePath("/admin/novedades");
    revalidatePath("/socios/novedades");
  });
}

export async function deleteUpdate(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("events.manage", { action: true });
    const up = await db.clubUpdate.findUniqueOrThrow({ where: { id }, include: { photos: true } });
    for (const p of up.photos) {
      const fo = await db.fileObject.findUnique({ where: { id: p.fileId } });
      if (fo) {
        await deleteObject(fo.key).catch(() => {});
        await db.fileObject.delete({ where: { id: fo.id } }).catch(() => {});
      }
    }
    await db.clubUpdate.delete({ where: { id } });
    await audit(u.id, "update.delete", "ClubUpdate", id, { title: up.title });
    revalidatePath("/admin/novedades");
    revalidatePath("/socios/novedades");
    return "Avance eliminado";
  });
}
