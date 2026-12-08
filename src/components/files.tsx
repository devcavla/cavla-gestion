import { db } from "@/lib/db";
import { ActionForm } from "./action-form";
import { uploadFile, deleteFile } from "@/server/files";
import type { FileEntity } from "@/lib/file-access";
import { displayDay } from "@/lib/dates";

export async function Files({ entity, entityId, canWrite, categories }: { entity: FileEntity; entityId: string; canWrite: boolean; categories: string[] }) {
  const files = await db.fileObject.findMany({ where: { entity, entityId }, orderBy: { createdAt: "desc" } });
  return (
    <div className="card space-y-3">
      <h2 className="h2">Documentación</h2>
      {files.length === 0 && <p className="text-sm text-muted">Sin archivos.</p>}
      <ul className="divide-y divide-border">
        {files.map((f) => (
          <li key={f.id} className="py-2 flex items-center gap-3 text-sm">
            <a className="link flex-1 truncate" href={`/api/files/${f.id}`}>{f.filename}</a>
            {f.category && <span className="badge">{f.category}</span>}
            <span className="text-muted text-xs">{displayDay(f.createdAt)} · {Math.ceil(f.size / 1024)} KB</span>
            {canWrite && (
              <ActionForm action={deleteFile.bind(null, f.id)} submit="Borrar" submitClass="btn btn-danger btn-sm" confirm={`¿Borrar ${f.filename}?`} />
            )}
          </li>
        ))}
      </ul>
      {canWrite && (
        <ActionForm action={uploadFile.bind(null, entity, entityId)} submit="Subir" resetOnOk className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
          <input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className="text-sm" />
          <select name="category" className="input w-auto">
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </ActionForm>
      )}
    </div>
  );
}
