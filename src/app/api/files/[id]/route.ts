import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { signedDownloadUrl } from "@/lib/s3";
import { assertFileAccess } from "@/lib/file-access";

// Descarga: valida permisos y redirige a una URL firmada de 60 s.
// Excepción: imágenes de instalaciones (vistas aéreas/mapas) son públicas: se muestran en las páginas de reserva sin login.
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const f = await db.fileObject.findUnique({ where: { id: (await ctx.params).id } });
  if (!f) return new NextResponse("No encontrado", { status: 404 });
  const publicImage = ["Facility", "Club", "Benefit", "ClubEvent", "ClubUpdate"].includes(f.entity) && f.contentType.startsWith("image/");
  if (!publicImage) {
    const u = await getCurrentUser();
    if (!u) return new NextResponse("No autenticado", { status: 401 });
    try {
      await assertFileAccess(u, f.entity, f.entityId, "read");
    } catch {
      return new NextResponse("No autorizado", { status: 403 });
    }
  }
  return NextResponse.redirect(await signedDownloadUrl(f.key, f.filename));
}
