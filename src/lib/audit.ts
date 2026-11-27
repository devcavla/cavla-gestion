import "server-only";
import { headers } from "next/headers";
import { db } from "./db";
import type { Prisma } from "@prisma/client";

export async function audit(userId: string | null, action: string, entity: string, entityId?: string, data?: Prisma.InputJsonValue) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
  await db.auditLog.create({ data: { userId, action, entity, entityId, data, ip } });
}
