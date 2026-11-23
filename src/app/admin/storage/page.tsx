import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { StorageMediaLibrary } from "@/components/admin/storage-media-library";
import { StorageOverviewPanel } from "@/components/admin/storage-overview";
import { StorageVideoList } from "@/components/admin/storage-video-list";
import { ShellPageHeader } from "@/components/shared/app-shell/app-shell";
import { PageSkeleton } from "@/components/shared/app-shell/page-skeleton";
import {
  getStorageOverview,
  listMediaWithUsage,
  listServiceVideos,
} from "@/server/queries/admin-storage";

export const metadata: Metadata = { title: "Storage" };

// R2 usage (from the database), the media library, where unused site images can be deleted, and the
// service videos (managed in each service's editor). Case files are read-only here.
export default async function AdminStoragePage() {
  const t = await getTranslations({ locale: "en", namespace: "admin.storage" });
  return (
    <>
      <ShellPageHeader title={t("title")} intro={t("intro")} />
      <Suspense fallback={<PageSkeleton />}>
        <Overview />
      </Suspense>
      <Suspense fallback={<PageSkeleton />}>
        <Media />
      </Suspense>
      <Suspense fallback={<PageSkeleton />}>
        <Videos />
      </Suspense>
    </>
  );
}

async function Overview() {
  // Both queries re-check the admin session.
  return <StorageOverviewPanel overview={await getStorageOverview()} />;
}

async function Videos() {
  return <StorageVideoList items={await listServiceVideos()} />;
}

async function Media() {
  const { configured, items } = await listMediaWithUsage();
  return <StorageMediaLibrary configured={configured} items={items} />;
}
