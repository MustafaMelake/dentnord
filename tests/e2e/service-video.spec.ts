import type { Page } from "@playwright/test";

import {
  cleanupE2EUsers,
  createService,
  createUser,
  getServiceVideo,
  getServiceVideoObjects,
} from "./support/db";
import { login, newUser } from "./support/helpers";
import { expect, test } from "./support/test";

// Service videos: the admin uploads straight to the R2 media bucket (presigned PUT), the save checks
// the stored object, replacing/removing/deleting deletes the old object, and the services page plays
// it without downloading anything before the visitor presses play.

test.describe.configure({ timeout: 180_000 });

let admin: ReturnType<typeof createUser>;

test.beforeAll(() => {
  cleanupE2EUsers();
  admin = createUser({ label: "video-admin", role: "ADMIN", name: "E2E Video Admin" });
});
test.afterAll(() => cleanupE2EUsers());

/** A real, playable WebM (VP8) recorded in the browser: Playwright's Chromium has no H.264. */
async function recordWebm(page: Page, color: string) {
  const base64 = await page.evaluate(async (fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const frame = () => {
        const t = performance.now() - started;
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = "#fff";
        ctx.fillRect((t / 5) % 320, 70, 40, 40);
        if (t < 1500) requestAnimationFrame(frame);
        else resolve();
      };
      frame();
    });
    recorder.stop();
    await stopped;
    const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  }, color);
  return Buffer.from(base64, "base64");
}

async function upload(page: Page, name: string, buffer: Buffer, mimeType = "video/webm") {
  await page.getByLabel("Video file").setInputFiles({ name, mimeType, buffer });
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save changes" }).click();
  const toast = page.getByText("Saved. The website is updated.");
  await expect(toast).toBeVisible();
  // The toast sits over the Save bar and pauses while hovered: move away and let it go.
  await page.mouse.move(0, 0);
  await expect(toast).toHaveCount(0, { timeout: 15_000 });
}

test("an admin uploads, replaces and removes a service video; visitors play it on demand", async ({
  browser,
}) => {
  const stamp = Date.now();
  const title = `E2E Video service ${stamp}`;
  const slug = `e2e-video-${stamp}`;
  const service = createService(slug, title);

  const lab = await newUser(browser);
  const page = lab.page;
  await login(page, admin.email, admin.password);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.goto(`/admin/services/${service.id}`);
  await expect(page.getByText("No video. The services page shows the photo.")).toBeVisible();

  // Wrong type: refused in the browser with export advice, nothing uploaded.
  await upload(page, "clip.mov", Buffer.from("not a video"), "video/quicktime");
  await expect(page.locator("#field-video [role=alert]")).toContainText(
    "isn't an MP4 or WebM video",
  );
  await expect(page.locator("#field-video [role=alert]")).toContainText(
    "MP4 (H.264), 1080p at most",
  );

  const first = await recordWebm(page, "#1f6feb");
  const second = await recordWebm(page, "#c9831f");

  // While the PUT is in flight: progress + Cancel, and Save waits. Cancel leaves nothing behind.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\.r2\.cloudflarestorage\.com\//, async (route) => {
    await held;
    await route.abort().catch(() => {});
  });
  await upload(page, "e2e-first.webm", first);
  await expect(page.getByText(/Uploading… \d+%/)).toBeVisible();
  await expect(page.getByText("Wait for the video upload to finish…")).toBeVisible();
  await expect(page.getByRole("button", { name: /Save changes|Saving/ })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel upload" }).click();
  release();
  await expect(page.getByText(/Uploading…/)).toHaveCount(0);
  await expect(page.getByText("No video. The services page shows the photo.")).toBeVisible();
  await page.unroute(/\.r2\.cloudflarestorage\.com\//);

  // Upload → preview (blob:) → save: the server checks the stored object before using it.
  await upload(page, "e2e-first.webm", first);
  await expect(page.locator("[data-video-summary]")).toContainText("not saved yet");
  expect(getServiceVideo(service.id)?.videoKey).toBeNull();
  await save(page);
  const saved = getServiceVideo(service.id)!;
  expect(saved.videoKey).toMatch(
    new RegExp(`^test/services/${service.id}/video-[0-9a-f-]{36}\\.webm$`),
  );
  expect(saved.videoContentType).toBe("video/webm");
  expect(saved.videoSizeBytes).toBe(first.length);
  expect(getServiceVideoObjects(service.id)).toEqual([saved.videoKey]);

  // /admin/storage lists it.
  await page.goto("/admin/storage");
  await expect(page.locator(`[data-storage-video='${service.id}']`)).toContainText(title);

  // The services page: only a poster button until play. No byte of the video before that.
  const visitor = await newUser(browser);
  const videoRequests: string[] = [];
  visitor.page.on("request", (r) => {
    if (r.url().includes(saved.videoKey!)) videoRequests.push(r.url());
  });
  await visitor.page.goto(`/en/services#${slug}`);
  const card = visitor.page.locator(`article#${slug}`);
  const play = card.getByRole("button", { name: `Play video: ${title}` });
  await expect(play).toBeVisible();
  await expect(card.locator("video")).toHaveCount(0);
  await visitor.page.waitForLoadState("networkidle");
  expect(videoRequests).toEqual([]);

  await play.click();
  const video = card.locator("video[data-service-video]");
  await expect(video).toHaveAttribute("controls", "");
  await expect(video).toHaveAttribute("playsinline", "");
  await expect(video).toHaveAttribute("preload", "metadata");
  await expect(video).not.toHaveAttribute("autoplay", /.*/);
  await expect(video.locator("source")).toHaveAttribute("src", new RegExp(`${saved.videoKey}$`));
  // It really plays (started by the click, with sound allowed).
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 })
    .toBeGreaterThan(0);
  expect(videoRequests.length).toBeGreaterThan(0);

  // Danish page: same video, Danish label.
  await visitor.page.goto(`/da/services#${slug}`);
  await expect(
    visitor.page.locator(`article#${slug}`).getByRole("button", { name: `Afspil video: ${title}` }),
  ).toBeVisible();
  await visitor.context.close();

  // Replace: the new object is used and the old one is deleted from R2.
  await page.goto(`/admin/services/${service.id}`);
  await expect(page.locator("[data-video-summary]")).toContainText("WebM");
  await upload(page, "e2e-second.webm", second);
  await expect(page.locator("[data-video-summary]")).toContainText("not saved yet");
  await save(page);
  const replaced = getServiceVideo(service.id)!;
  expect(replaced.videoKey).not.toBe(saved.videoKey);
  expect(replaced.videoSizeBytes).toBe(second.length);
  expect(getServiceVideoObjects(service.id)).toEqual([replaced.videoKey]);

  // Replace without saving, then remove: the unsaved upload is discarded at once, and saving
  // removes the service's video and its file.
  await upload(page, "e2e-third.webm", first);
  await expect(page.locator("[data-video-summary]")).toContainText("not saved yet");
  await page.getByRole("button", { name: "Remove video" }).click();
  await expect(page.getByText("No video. The services page shows the photo.")).toBeVisible();
  await expect.poll(() => getServiceVideoObjects(service.id).length).toBe(1);
  await save(page);
  expect(getServiceVideo(service.id)?.videoKey).toBeNull();
  expect(getServiceVideoObjects(service.id)).toEqual([]);

  // Deleting the service deletes its video too.
  await upload(page, "e2e-fourth.webm", second);
  await expect(page.locator("[data-video-summary]")).toContainText("not saved yet");
  await save(page);
  expect(getServiceVideoObjects(service.id)).toHaveLength(1);
  await page.goto("/admin/services");
  await page.getByRole("button", { name: `Delete: ${title}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Deleted.")).toBeVisible();
  expect(getServiceVideoObjects(service.id)).toEqual([]);

  await lab.context.close();
});
