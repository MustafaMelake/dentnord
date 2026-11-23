import "server-only";

import { env } from "@/env";
import {
  deleteMedia,
  headMedia,
  mediaStorageStatus,
  verifyVideoUploadToken,
} from "@/lib/media-storage";
import { isAllowedVideo, isServiceVideoKey } from "@/lib/service-video";
import { AdminActionError, type Actor } from "@/server/services/admin-action";

// Attaching, replacing and removing a service's video (rules: lib/service-video.ts). The form sends
// what it wants; this decides what the service row should hold, after checking a new upload against
// its token and against what R2 actually stored (HEAD). Old objects are deleted only after the
// database commit (deleteVideoObject), so a failed save never leaves a service pointing at nothing.

export type VideoFields = {
  videoKey: string | null;
  videoContentType: string | null;
  videoSizeBytes: number | null;
};

const NO_VIDEO: VideoFields = { videoKey: null, videoContentType: null, videoSizeBytes: null };

/**
 * The video columns to write, or undefined to leave them as they are.
 * `video`: undefined = unchanged, null = remove, `{ key, token: null }` = keep the current one,
 * `{ key, token }` = a new upload for this service (`serviceId` null while creating).
 */
export async function resolveVideoChange({
  serviceId,
  video,
  currentKey,
  actor,
}: {
  serviceId: string | null;
  video: { key: string; token: string | null } | null | undefined;
  currentKey: string | null;
  actor: Actor;
}): Promise<VideoFields | undefined> {
  if (video === undefined) return undefined;
  if (video === null) return currentKey ? NO_VIDEO : undefined;
  if (video.key === currentKey) return undefined;

  // A key the service doesn't have, without a token: the video was changed elsewhere meanwhile.
  if (!video.token) throw new AdminActionError("invalid", { video: "videoChanged" });
  if (!mediaStorageStatus().configured) throw new AdminActionError("notConfigured");
  if (!isServiceVideoKey(video.key, env.R2_KEY_PREFIX))
    throw new AdminActionError("invalid", { video: "videoRejected" });

  const claims = verifyVideoUploadToken(video.token, video.key, actor.id);
  if (!claims || claims.serviceId !== serviceId)
    throw new AdminActionError("invalid", { video: "videoExpired" });

  const stored = await headMedia(video.key);
  if (!stored) throw new AdminActionError("invalid", { video: "videoMissing" });
  if (
    !isAllowedVideo(stored.contentType, stored.sizeBytes) ||
    stored.contentType !== claims.contentType ||
    stored.sizeBytes !== claims.sizeBytes
  ) {
    await deleteVideoObject(video.key);
    throw new AdminActionError("invalid", { video: "videoRejected" });
  }
  return {
    videoKey: video.key,
    videoContentType: stored.contentType,
    videoSizeBytes: stored.sizeBytes,
  };
}

/**
 * Best effort: deletes a video object nothing should reference any more. A failure is only logged
 * (key-free): the nightly cleanup deletes unreferenced videos (lib/service-video.ts).
 */
export async function deleteVideoObject(key: string | null | undefined) {
  if (!key || !mediaStorageStatus().configured) return;
  try {
    await deleteMedia(key);
  } catch (error) {
    console.error("[service-video] delete failed", error instanceof Error ? error.name : "error");
  }
}
