import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { env } from "@/env";
import { getR2Client, requireR2Client } from "@/lib/r2";
import {
  buildServiceVideoKey,
  serviceVideoPrefix,
  VIDEO_PUT_TTL_SECONDS,
  VIDEO_TOKEN_TTL_MS,
  type StoredVideoObject,
} from "@/lib/service-video";
import {
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  type MediaType,
  type VideoType,
} from "@/lib/validation/admin";

// Public site images: R2 bucket R2_MEDIA_BUCKET (public read, EU jurisdiction), served from
// R2_MEDIA_PUBLIC_URL. Flow: admin asks for a presigned PUT (type + size are signed, so R2 rejects
// anything else) → browser uploads directly → admin finalises: we HEAD the object, re-check type and
// size, and only then record a MediaAsset. File bytes never pass through Next.js.

const UPLOAD_TTL_SECONDS = 10 * 60;

/** Configured = real R2 credentials + a public https URL for the bucket. */
export function mediaStorageStatus():
  { configured: true; publicUrl: string } | { configured: false } {
  const publicUrl = env.R2_MEDIA_PUBLIC_URL;
  if (!getR2Client() || !publicUrl) return { configured: false };
  const url = new URL(publicUrl);
  if (url.protocol !== "https:" || /placeholder|example/i.test(url.hostname))
    return { configured: false };
  return { configured: true, publicUrl: publicUrl.replace(/\/+$/, "") };
}

export function mediaPublicUrl(key: string) {
  const status = mediaStorageStatus();
  if (!status.configured) throw new Error("Media storage is not configured");
  return `${status.publicUrl}/${key}`;
}

/** media/2026/10/<uuid>.webp */
export function buildMediaKey(contentType: MediaType) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `media/${now.getUTCFullYear()}/${month}/${crypto.randomUUID()}.${MEDIA_TYPES[contentType]}`;
}

export function presignMediaPut(
  key: string,
  contentType: MediaType | VideoType,
  sizeBytes: number,
  expiresIn = UPLOAD_TTL_SECONDS,
) {
  return getSignedUrl(
    requireR2Client(),
    new PutObjectCommand({
      Bucket: env.R2_MEDIA_BUCKET,
      Key: key,
      ContentType: contentType,
      ContentLength: sizeBytes,
      CacheControl: "public, max-age=31536000, immutable",
    }),
    { expiresIn, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

/** What R2 actually stored, or null if the object doesn't exist. */
export async function headMedia(key: string) {
  try {
    const res = await requireR2Client().send(
      new HeadObjectCommand({ Bucket: env.R2_MEDIA_BUCKET, Key: key }),
    );
    return { sizeBytes: res.ContentLength ?? 0, contentType: res.ContentType ?? "" };
  } catch {
    return null;
  }
}

export function deleteMedia(key: string) {
  return requireR2Client().send(new DeleteObjectCommand({ Bucket: env.R2_MEDIA_BUCKET, Key: key }));
}

/** Every service video object in the bucket (for the nightly orphan sweep). */
export async function listServiceVideoObjects(): Promise<StoredVideoObject[]> {
  const objects: StoredVideoObject[] = [];
  let token: string | undefined;
  do {
    const page = await requireR2Client().send(
      new ListObjectsV2Command({
        Bucket: env.R2_MEDIA_BUCKET,
        Prefix: serviceVideoPrefix(env.R2_KEY_PREFIX),
        ContinuationToken: token,
      }),
    );
    for (const o of page.Contents ?? []) {
      if (o.Key && o.LastModified)
        objects.push({ key: o.Key, lastModified: o.LastModified, sizeBytes: o.Size ?? 0 });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

export function isAllowedMedia(contentType: string, sizeBytes: number) {
  return contentType in MEDIA_TYPES && sizeBytes > 0 && sizeBytes <= MEDIA_MAX_BYTES;
}

// ── Upload tokens ─────────────────────────────────────────────────────────────
// Binds "finalise" to an upload we presigned for this admin, with these dimensions, recently.

export type UploadClaims = {
  key: string;
  contentType: MediaType;
  sizeBytes: number;
  width: number;
  height: number;
  userId: string;
  exp: number;
};

// Separate HMAC keys per purpose, so an image token can never stand in for a video token.
type TokenPurpose = "media-upload" | "service-video";

const sign = (purpose: TokenPurpose, payload: string) =>
  createHmac("sha256", `${env.BETTER_AUTH_SECRET}:${purpose}`).update(payload).digest("base64url");

function createToken(purpose: TokenPurpose, claims: object, ttlMs: number) {
  const payload = Buffer.from(JSON.stringify({ ...claims, exp: Date.now() + ttlMs })).toString(
    "base64url",
  );
  return `${payload}.${sign(purpose, payload)}`;
}

function readToken<T extends { key: string; userId: string; exp: number }>(
  purpose: TokenPurpose,
  token: string,
  key: string,
  userId: string,
): T | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(purpose, payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as T;
  if (claims.key !== key || claims.userId !== userId || claims.exp < Date.now()) return null;
  return claims;
}

export function createUploadToken(claims: Omit<UploadClaims, "exp">) {
  return createToken("media-upload", claims, UPLOAD_TTL_SECONDS * 1000);
}

export function verifyUploadToken(token: string, key: string, userId: string) {
  return readToken<UploadClaims>("media-upload", token, key, userId);
}

// ── Service videos ───────────────────────────────────────────────────────────
// Same flow as images, but the token is checked when the service is saved (the form holds it until
// then), and it is bound to the service it was issued for (null = a service being created).

export type VideoUploadClaims = {
  key: string;
  contentType: VideoType;
  sizeBytes: number;
  serviceId: string | null;
  userId: string;
  exp: number;
};

export function buildVideoKey(serviceId: string | null, contentType: VideoType) {
  return buildServiceVideoKey(env.R2_KEY_PREFIX, serviceId, contentType, crypto.randomUUID());
}

export function presignVideoPut(key: string, contentType: VideoType, sizeBytes: number) {
  return presignMediaPut(key, contentType, sizeBytes, VIDEO_PUT_TTL_SECONDS);
}

export function createVideoUploadToken(claims: Omit<VideoUploadClaims, "exp">) {
  return createToken("service-video", claims, VIDEO_TOKEN_TTL_MS);
}

export function verifyVideoUploadToken(token: string, key: string, userId: string) {
  return readToken<VideoUploadClaims>("service-video", token, key, userId);
}
