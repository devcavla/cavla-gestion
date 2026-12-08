import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readCredentialToken } from "@/lib/credencial";
import { signedDownloadUrl } from "@/lib/s3";

// La foto de la credencial se sirve sólo a quien trae el código firmado del QR.
export async function GET(_: Request, ctx: { params: Promise<{ token: string }> }) {
  const memberId = await readCredentialToken((await ctx.params).token);
  if (!memberId) return new NextResponse("Credencial no válida", { status: 404 });
  const m = await db.member.findUnique({ where: { id: memberId }, select: { photoFileId: true } });
  if (!m?.photoFileId) return new NextResponse("Sin foto", { status: 404 });
  const f = await db.fileObject.findUnique({ where: { id: m.photoFileId } });
  if (!f || f.entity !== "MemberPhoto" || f.entityId !== memberId) return new NextResponse("Sin foto", { status: 404 });
  return NextResponse.redirect(await signedDownloadUrl(f.key, f.filename));
}
