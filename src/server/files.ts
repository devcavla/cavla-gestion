"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, hasPerm } from "@/lib/session";
import { assertFileAccess, type FileEntity } from "@/lib/file-access";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

export async function uploadFile(entity: FileEntity, entityId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    if (!hasPerm(u, "files.upload")) throw new Error("No autorizado");
    const cfg = await assertFileAccess(u, entity, entityId, "write");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Elegí un archivo");
    if (file.size > MAX_FILE_BYTES) throw new UserError("Máximo 10 MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniff(bytes);
    if (!type) throw new UserError("Formato no permitido (PDF, DOCX, JPG, PNG o WEBP)");
    const key = await putObject(entity.toLowerCase(), entityId, file.name, type, bytes);
    const f = await db.fileObject.create({
      data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity, entityId, category: String(fd.get("category") ?? "") || null, uploadedById: u.id },
    });
    await audit(u.id, "file.upload", entity, entityId, { fileId: f.id, filename: f.filename });
    revalidatePath(cfg.path(entityId));
    return "Archivo subido";
  });
}

export async function deleteFile(fileId: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    const f = await db.fileObject.findUniqueOrThrow({ where: { id: fileId } });
    const cfg = await assertFileAccess(u, f.entity, f.entityId, "write");
    await deleteObject(f.key);
    await db.fileObject.delete({ where: { id: f.id } });
    await audit(u.id, "file.delete", f.entity, f.entityId, { fileId: f.id, filename: f.filename });
    revalidatePath(cfg.path(f.entityId));
    return "Eliminado";
  });
}
