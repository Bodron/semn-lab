import "server-only";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const bucket = process.env.BUCKET_NAME?.trim();
const region = process.env.BUCKET_REGION?.trim() || process.env.AWS_REGION?.trim();
let s3: S3Client | undefined;

export function avatarStorageConfigured() {
  return Boolean(bucket && region);
}

function storage() {
  if (!bucket || !region) throw new Error("Missing S3 bucket or region");
  return s3 ??= new S3Client({ region });
}

function objectFor(id: string) {
  return { Bucket: bucket, Key: `avatars/${id}.webp` };
}

export async function uploadAvatar(id: string, image: Buffer) {
  await storage().send(new PutObjectCommand({
    ...objectFor(id), Body: image, ContentType: "image/webp",
  }), { abortSignal: AbortSignal.timeout(8000) });
}

export async function removeAvatar(id: string) {
  await storage().send(new DeleteObjectCommand(objectFor(id)), { abortSignal: AbortSignal.timeout(8000) });
}

export async function downloadAvatar(id: string) {
  const result = await storage().send(new GetObjectCommand(objectFor(id)), { abortSignal: AbortSignal.timeout(8000) });
  return result.Body?.transformToByteArray();
}
