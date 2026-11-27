"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr, optInt, reqStr } from "@/lib/form";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

const CLUB_ID = "club";

/** Lee el archivo del form y lo guarda en S3. Devuelve el FileObject creado. */
async function upload(file: File, category: string, userId: string, onlyImages = false) {
  if (file.size > MAX_FILE_BYTES) throw new UserError("El archivo no puede superar los 10 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) throw new UserError("Formato no permitido (PDF, JPG, PNG o WEBP)");
  if (onlyImages && !type.startsWith("image/")) throw new UserError("Subí una imagen (JPG, PNG o WEBP)");
  const key = await putObject("club", CLUB_ID, file.name, type, bytes);
  return db.fileObject.create({
    data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "Club", entityId: CLUB_ID, category, uploadedById: userId },
  });
}

export async function saveClubInfo(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = z.object({
      name: reqStr(120),
      shortName: reqStr(20),
      foundedYear: optInt,
      motto: optStr,
      address: optStr,
      lat: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(-90).max(90).optional()),
      lng: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(-180).max(180).optional()),
      phone: optStr,
      whatsapp: optStr,
      email: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().email("Email inválido").optional()),
      instagram: optStr,
      facebook: optStr,
      website: optStr,
      officeHours: optStr,
      about: optStr,
    }).parse(Object.fromEntries(fd.entries()));

    const data = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v ?? null]));
    await db.clubInfo.upsert({ where: { id: CLUB_ID }, create: { id: CLUB_ID, ...data, name: d.name, shortName: d.shortName }, update: data });
    await audit(u.id, "club.update", "ClubInfo", CLUB_ID);
    revalidatePath("/admin/club");
    revalidatePath("/socios/club");
  });
}

export async function uploadStatute(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí el archivo del estatuto");
    const fo = await upload(file, "Estatuto", u.id);
    if (fo.contentType !== "application/pdf") throw new UserError("El estatuto tiene que ser un PDF");
    const prev = await db.clubInfo.findUnique({ where: { id: CLUB_ID } });
    await db.clubInfo.upsert({ where: { id: CLUB_ID }, create: { id: CLUB_ID, statuteFileId: fo.id }, update: { statuteFileId: fo.id } });
    // La versión anterior queda archivada: no se borra, por si hay que consultarla
    if (prev?.statuteFileId) await db.fileObject.update({ where: { id: prev.statuteFileId }, data: { category: "Estatuto (anterior)" } });
    await audit(u.id, "club.statute_upload", "ClubInfo", CLUB_ID, { fileId: fo.id });
    revalidatePath("/admin/club");
    revalidatePath("/socios/club");
    return "Estatuto actualizado";
  });
}

/** Foto de portada del portal del socio */
export async function uploadCover(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí una imagen");
    const fo = await upload(file, "Portada", u.id, true);
    await db.clubInfo.upsert({ where: { id: CLUB_ID }, create: { id: CLUB_ID, coverFileId: fo.id }, update: { coverFileId: fo.id } });
    await audit(u.id, "club.cover_upload", "ClubInfo", CLUB_ID);
    revalidatePath("/admin/club");
    revalidatePath("/socios");
    return "Portada actualizada";
  });
}

export async function addPhoto(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí una imagen");
    const d = z.object({ title: reqStr(120), year: optInt, caption: optStr }).parse(Object.fromEntries(fd.entries()));
    if (d.year && (d.year < 1900 || d.year > new Date().getFullYear())) throw new UserError("Año inválido");
    const fo = await upload(file, "Foto", u.id, true);
    const last = await db.clubPhoto.findFirst({ orderBy: { order: "desc" }, select: { order: true } });
    await db.clubPhoto.create({ data: { fileId: fo.id, title: d.title, year: d.year ?? null, caption: d.caption ?? null, order: (last?.order ?? 0) + 1 } });
    await audit(u.id, "club.photo_add", "ClubInfo", CLUB_ID, { title: d.title });
    revalidatePath("/admin/club");
    revalidatePath("/socios/club");
    return "Foto agregada";
  });
}

export async function savePhoto(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = z.object({ title: reqStr(120), year: optInt, caption: optStr, order: optInt, active: z.preprocess((v) => v === "on", z.boolean()) }).parse(Object.fromEntries(fd.entries()));
    await db.clubPhoto.update({ where: { id }, data: { title: d.title, year: d.year ?? null, caption: d.caption ?? null, order: d.order ?? 0, active: d.active } });
    await audit(u.id, "club.photo_update", "ClubInfo", CLUB_ID, { photoId: id });
    revalidatePath("/admin/club");
    revalidatePath("/socios/club");
  });
}

export async function deletePhoto(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const photo = await db.clubPhoto.findUniqueOrThrow({ where: { id } });
    const fo = await db.fileObject.findUnique({ where: { id: photo.fileId } });
    if (fo) {
      await deleteObject(fo.key);
      await db.fileObject.delete({ where: { id: fo.id } });
    }
    await db.clubPhoto.delete({ where: { id } });
    await audit(u.id, "club.photo_delete", "ClubInfo", CLUB_ID, { title: photo.title });
    revalidatePath("/admin/club");
    revalidatePath("/socios/club");
    return "Foto eliminada";
  });
}
