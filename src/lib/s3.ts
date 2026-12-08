import "server-only";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";

export const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: process.env.S3_ACCESS_KEY_ID
    ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" }
    : undefined, // en AWS usar rol IAM
});

// Cliente sólo para firmar URLs de descarga con el host que ve el navegador
const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || undefined;
const signer = publicEndpoint === (process.env.S3_ENDPOINT || undefined)
  ? s3
  : new S3Client({ region: process.env.S3_REGION ?? "us-east-1", endpoint: publicEndpoint, forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true", credentials: s3.config.credentials });

const bucket = () => process.env.S3_BUCKET ?? "cavla-files";

export const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function putObject(entity: string, entityId: string, filename: string, contentType: string, body: Uint8Array) {
  const safe = filename.replace(/[^\w.\-]+/g, "_").slice(-80);
  const key = `${entity}/${entityId}/${randomUUID()}-${safe}`;
  await s3.send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType, ServerSideEncryption: process.env.S3_ENDPOINT ? undefined : "AES256" }));
  return key;
}

/** URL firmada de corta duración: el bucket es privado. */
export async function signedDownloadUrl(key: string, filename: string) {
  return getSignedUrl(
    signer,
    new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: `attachment; filename="${filename.replace(/"/g, "")}"` }),
    { expiresIn: 60 },
  );
}

export async function deleteObject(key: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
