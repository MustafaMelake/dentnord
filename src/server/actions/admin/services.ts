"use server";

import { z } from "zod";

import { db } from "@/lib/db";
import {
  buildVideoKey,
  mediaStorageStatus,
  presignVideoPut,
  createVideoUploadToken,
  verifyVideoUploadToken,
} from "@/lib/media-storage";
import {
  serviceSchema,
  slugify,
  videoDiscardSchema,
  videoUploadSchema,
} from "@/lib/validation/admin";
import { AdminActionError, runAdminAction } from "@/server/services/admin-action";
import { recordAudit } from "@/server/services/audit";
import { invalidate, nextSortOrder } from "@/server/services/content-admin";
import { deleteVideoObject, resolveVideoChange } from "@/server/services/service-video";

const input = serviceSchema.extend({ id: z.string().trim().max(64).nullable() });

/** Create (id = null) or update a service. */
export async function saveService(data: z.input<typeof input>) {
  return runAdminAction(
    input,
    data,
    async (
      {
        id,
        title,
        summary,
        description,
        price,
        priceNote,
        imageId,
        video,
        videoPosterId,
        published,
      },
      actor,
    ) => {
      const current = id
        ? await db.service.findUnique({ where: { id }, select: { videoKey: true } })
        : null;
      if (id && !current) throw new AdminActionError("notFound");
      // Checked against R2 (HEAD) before the transaction: no network calls while it holds locks.
      const videoFields = await resolveVideoChange({
        serviceId: id,
        video,
        currentKey: current?.videoKey ?? null,
        actor,
      });

      const finalVideoKey = videoFields ? videoFields.videoKey : (current?.videoKey ?? null);
      const fields = {
        title,
        summary,
        description,
        priceAmount: price.priceAmount,
        priceFrom: price.priceFrom,
        priceNote,
        imageId,
        // A poster without a video would keep the image "in use" in /admin/storage for nothing.
        videoPosterId: finalVideoKey ? videoPosterId : null,
        ...videoFields,
        published,
      };
      const { savedId, replacedKey } = await db.$transaction(async (tx) => {
        if (id) {
          const before = await tx.service.findUniqueOrThrow({ where: { id }, select: auditSelect });
          // The video changed between our check and now (another tab saved): don't overwrite it.
          if (videoFields && before.videoKey !== (current?.videoKey ?? null))
            throw new AdminActionError("invalid", { video: "videoChanged" });
          const after = await tx.service.update({
            where: { id },
            data: fields,
            select: auditSelect,
          });
          await recordAudit(tx, {
            actor,
            action: "CONTENT_UPDATED",
            targetType: "service",
            targetId: id,
            label: title.en || title.da,
            before,
            after,
          });
          const replaced =
            before.videoKey && before.videoKey !== after.videoKey ? before.videoKey : null;
          return { savedId: id, replacedKey: replaced };
        }
        const created = await tx.service.create({
          data: {
            ...fields,
            slug: await uniqueSlug(tx, title.en || title.da),
            sortOrder: await nextSortOrder("service"),
          },
          select: { ...auditSelect, id: true },
        });
        await recordAudit(tx, {
          actor,
          action: "CONTENT_CREATED",
          targetType: "service",
          targetId: created.id,
          label: title.en || title.da,
          after: created,
        });
        return { savedId: created.id, replacedKey: null };
      });
      // After the commit: the old video is no longer referenced (the nightly cleanup retries).
      await deleteVideoObject(replacedKey);
      invalidate("service");
      return { id: savedId };
    },
  );
}

/**
 * Step 1 of a video upload: a presigned PUT for one file, straight from the browser to the public
 * media bucket. The key is built here; type and length are signed into the URL, so R2 refuses any
 * other file. The token lets saveService attach exactly this object to exactly this service.
 */
export async function createServiceVideoUpload(data: z.input<typeof videoUploadSchema>) {
  return runAdminAction(
    videoUploadSchema,
    data,
    async ({ serviceId, contentType, sizeBytes }, actor) => {
      if (!mediaStorageStatus().configured) throw new AdminActionError("notConfigured");
      if (
        serviceId &&
        !(await db.service.findUnique({ where: { id: serviceId }, select: { id: true } }))
      )
        throw new AdminActionError("notFound");
      const key = buildVideoKey(serviceId, contentType);
      const url = await presignVideoPut(key, contentType, sizeBytes);
      const token = createVideoUploadToken({
        key,
        contentType,
        sizeBytes,
        serviceId,
        userId: actor.id,
      });
      return { key, url, token, headers: { "Content-Type": contentType } };
    },
  );
}

/**
 * An upload the admin replaced or removed before saving: delete it now instead of waiting for the
 * nightly cleanup. Only with its token, and never while a service references the key.
 */
export async function discardServiceVideoUpload(data: z.input<typeof videoDiscardSchema>) {
  return runAdminAction(videoDiscardSchema, data, async ({ key, token }, actor) => {
    if (!verifyVideoUploadToken(token, key, actor.id)) throw new AdminActionError("notAllowed");
    const used = await db.service.findUnique({ where: { videoKey: key }, select: { id: true } });
    if (!used) await deleteVideoObject(key);
  });
}

const auditSelect = {
  title: true,
  summary: true,
  description: true,
  priceAmount: true,
  priceFrom: true,
  priceNote: true,
  imageId: true,
  videoKey: true,
  videoSizeBytes: true,
  videoPosterId: true,
  published: true,
} as const;

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function uniqueSlug(tx: Tx, title: string) {
  const base = slugify(title) || "service";
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await tx.service.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}
