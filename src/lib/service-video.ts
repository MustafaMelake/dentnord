import { VIDEO_MAX_BYTES, VIDEO_TYPES, type VideoType } from "./validation/admin";

// Service videos (pure rules, unit-tested in tests/unit/service-video.test.ts). One optional video per
// service, in the public media bucket next to the site images. The browser PUTs it straight to R2
// with a presigned URL (type and length signed), so the bytes never pass through a Vercel function.
// The service only points at it after the save verified the stored object (HEAD).
//
// Lifecycle: a replaced or removed video, or the video of a deleted service, is deleted from R2 right
// after the database commit. Anything that slips through (a failed delete, an upload the admin never
// saved, a closed tab) is an object under services/ that no service references: the nightly storage
// cleanup deletes those once they are older than ORPHAN_VIDEO_AGE_MS.

/** How long the presigned PUT URL accepts a new upload. */
export const VIDEO_PUT_TTL_SECONDS = 30 * 60;

/**
 * How long an upload token can still be saved onto a service. Must stay well below
 * ORPHAN_VIDEO_AGE_MS: the cleanup must never delete an object a valid token can still attach.
 */
export const VIDEO_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

/** Unreferenced video objects older than this are deleted by the nightly cleanup. */
export const ORPHAN_VIDEO_AGE_MS = 24 * 60 * 60 * 1000;

/** Every service video lives under this prefix (R2_KEY_PREFIX first, e.g. "test/" in E2E runs). */
export const serviceVideoPrefix = (keyPrefix = "") => `${keyPrefix}services/`;

/** [prefix]services/<serviceId|new>/video-<uuid>.<mp4|webm> */
export function buildServiceVideoKey(
  keyPrefix: string,
  serviceId: string | null,
  contentType: VideoType,
  uuid: string,
) {
  const owner = serviceId && /^[A-Za-z0-9_-]+$/.test(serviceId) ? serviceId : "new";
  return `${serviceVideoPrefix(keyPrefix)}${owner}/video-${uuid}.${VIDEO_TYPES[contentType]}`;
}

/** Only keys this app could have generated (guards the save and the discard action). */
export function isServiceVideoKey(key: string, keyPrefix = "") {
  const prefix = serviceVideoPrefix(keyPrefix);
  return (
    key.startsWith(prefix) &&
    /^[A-Za-z0-9_-]+\/video-[0-9a-f-]{36}\.(mp4|webm)$/.test(key.slice(prefix.length))
  );
}

export function isAllowedVideo(contentType: string, sizeBytes: number) {
  return contentType in VIDEO_TYPES && sizeBytes > 0 && sizeBytes <= VIDEO_MAX_BYTES;
}

export type StoredVideoObject = { key: string; lastModified: Date; sizeBytes: number };

/** Objects under services/ that no service references and that are old enough to be abandoned. */
export function findOrphanVideos(
  objects: StoredVideoObject[],
  referencedKeys: Set<string>,
  now: Date,
): StoredVideoObject[] {
  const cutoff = now.getTime() - ORPHAN_VIDEO_AGE_MS;
  return objects.filter((o) => !referencedKeys.has(o.key) && o.lastModified.getTime() < cutoff);
}
