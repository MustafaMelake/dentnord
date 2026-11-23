import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildServiceVideoKey,
  findOrphanVideos,
  isAllowedVideo,
  isServiceVideoKey,
  ORPHAN_VIDEO_AGE_MS,
  serviceVideoPrefix,
  VIDEO_PUT_TTL_SECONDS,
  VIDEO_TOKEN_TTL_MS,
} from "../../src/lib/service-video";
import { findMediaUsages } from "../../src/lib/storage-usage";
import { serviceSchema, VIDEO_MAX_BYTES, videoUploadSchema } from "../../src/lib/validation/admin";

const UUID = "0b7e3c2a-9f41-4d2e-8a55-3c1f0e6d9b27";
const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-11-23T03:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe("service video keys", () => {
  it("builds the key on the server: prefix, service, random name, extension from the type", () => {
    assert.equal(
      buildServiceVideoKey("", "cmabc123", "video/mp4", UUID),
      `services/cmabc123/video-${UUID}.mp4`,
    );
    assert.equal(
      buildServiceVideoKey("test/", null, "video/webm", UUID),
      `test/services/new/video-${UUID}.webm`,
    );
    // Anything odd in the id never reaches the key.
    assert.equal(
      buildServiceVideoKey("", "../media/x", "video/mp4", UUID),
      `services/new/video-${UUID}.mp4`,
    );
    assert.equal(serviceVideoPrefix("dev/"), "dev/services/");
  });

  it("recognises only keys it could have built", () => {
    assert.equal(isServiceVideoKey(`services/abc/video-${UUID}.mp4`), true);
    assert.equal(isServiceVideoKey(`test/services/new/video-${UUID}.webm`, "test/"), true);
    assert.equal(isServiceVideoKey(`test/services/new/video-${UUID}.webm`), false);
    assert.equal(isServiceVideoKey(`media/2026/11/${UUID}.webp`), false);
    assert.equal(isServiceVideoKey(`services/abc/video-${UUID}.mov`), false);
    assert.equal(isServiceVideoKey(`services/a/b/video-${UUID}.mp4`), false);
  });
});

describe("service video files", () => {
  it("accepts MP4 and WebM up to 200 MB", () => {
    assert.equal(VIDEO_MAX_BYTES, 200 * 1024 * 1024);
    assert.equal(isAllowedVideo("video/mp4", 1), true);
    assert.equal(isAllowedVideo("video/webm", VIDEO_MAX_BYTES), true);
    assert.equal(isAllowedVideo("video/mp4", VIDEO_MAX_BYTES + 1), false);
    assert.equal(isAllowedVideo("video/quicktime", 1000), false);
    assert.equal(isAllowedVideo("video/mp4", 0), false);
  });

  it("validates the presign request with the admin's error keys", () => {
    const ok = { serviceId: null, contentType: "video/mp4", sizeBytes: 5_000_000 };
    assert.equal(videoUploadSchema.safeParse(ok).success, true);
    const issue = (input: object) =>
      videoUploadSchema.safeParse({ ...ok, ...input }).error?.issues[0]?.message;
    assert.equal(issue({ contentType: "video/quicktime" }), "videoType");
    assert.equal(issue({ sizeBytes: VIDEO_MAX_BYTES + 1 }), "videoTooLarge");
  });

  it("keeps the service form's video optional (old clients leave it out)", () => {
    const base = {
      title: { da: "Guide", en: "Guide" },
      summary: { da: "", en: "" },
      description: { da: "", en: "" },
      price: { onRequest: true, amount: "", from: false },
      priceNote: { da: "", en: "" },
      imageId: null,
      published: true,
    };
    const parsed = serviceSchema.parse(base);
    assert.equal(parsed.video, undefined, "left out = unchanged");
    assert.equal(parsed.videoPosterId, null);
    assert.equal(serviceSchema.parse({ ...base, video: null }).video, null);
    assert.deepEqual(serviceSchema.parse({ ...base, video: { key: "k", token: null } }).video, {
      key: "k",
      token: null,
    });
  });
});

describe("orphan service videos", () => {
  it("never deletes what a valid upload token could still attach", () => {
    assert.ok(VIDEO_TOKEN_TTL_MS + VIDEO_PUT_TTL_SECONDS * 1000 < ORPHAN_VIDEO_AGE_MS);
  });

  it("selects unreferenced objects older than 24 h", () => {
    const obj = (key: string, age: number) => ({ key, lastModified: ago(age), sizeBytes: 1 });
    const orphans = findOrphanVideos(
      [obj("live", 72 * HOUR), obj("old", 25 * HOUR), obj("fresh", 23 * HOUR)],
      new Set(["live"]),
      NOW,
    );
    assert.deepEqual(
      orphans.map((o) => o.key),
      ["old"],
    );
  });
});

describe("poster images in the storage page", () => {
  it("count as used, so they can't be deleted while a service video shows them", () => {
    const usages = findMediaUsages({
      mediaIds: ["poster", "photo"],
      services: [{ id: "s1", title: "Guides", imageId: "photo", videoPosterId: "poster" }],
      portfolioImages: [],
      settings: [],
    });
    assert.deepEqual(usages.get("poster"), [
      { type: "servicePoster", id: "s1", title: "Guides", href: "/admin/services/s1" },
    ]);
    assert.equal(usages.get("photo")?.[0]?.type, "service");
  });
});
