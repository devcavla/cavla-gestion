import "server-only";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { db } from "./db";
import { s3 } from "./s3";

export type Check = { ok: boolean; ms: number };

async function timed(fn: () => Promise<unknown>, timeoutMs = 3000): Promise<Check> {
  const t0 = Date.now();
  try {
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs))]);
    return { ok: true, ms: Date.now() - t0 };
  } catch (e) {
    console.error("[health]", e instanceof Error ? e.message : e);
    return { ok: false, ms: Date.now() - t0 };
  }
}

export async function readiness() {
  const [database, storage] = await Promise.all([
    timed(() => db.$queryRaw`SELECT 1`),
    timed(() => s3.send(new HeadBucketCommand({ Bucket: process.env.S3_BUCKET ?? "cavla-files" }))),
  ]);
  return { ok: database.ok && storage.ok, checks: { database, storage } };
}
