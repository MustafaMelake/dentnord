import { ExternalLink, Film } from "lucide-react";
import { getTranslations } from "next-intl/server";
import NextLink from "next/link";

import { Badge } from "@/components/ui/badge";
import { formatBytes } from "@/lib/storage-limits";
import type { ServiceVideoItem } from "@/server/queries/admin-storage";

// /admin/storage: every service video (public media bucket). Each belongs to exactly one service, so
// it is replaced or removed in that service's editor, which also deletes the file from storage.
// Uploads that were never saved are deleted by the nightly cleanup.

export async function StorageVideoList({ items }: { items: ServiceVideoItem[] }) {
  const t = await getTranslations({ locale: "en", namespace: "admin.storage.videos" });
  const total = items.reduce((sum, i) => sum + i.sizeBytes, 0);
  return (
    <section aria-labelledby="storage-videos-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="storage-videos-heading" className="font-mono text-label text-ink-muted">
          {t("heading")}
        </h2>
        <p className="text-sm text-ink-muted">
          {t("intro", { count: items.length, size: formatBytes(total) })}
        </p>
      </div>
      {items.length === 0 ? (
        <p className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-ink-muted">
          {t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
          {items.map((v) => (
            <li
              key={v.serviceId}
              data-storage-video={v.serviceId}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
            >
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-muted"
              >
                <Film className="size-5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <NextLink
                  href={`/admin/services/${v.serviceId}`}
                  className="truncate font-medium text-ink hover:underline"
                >
                  {v.title || t("untitled")}
                </NextLink>
                <p className="text-sm text-ink-muted tabular-nums">
                  {formatBytes(v.sizeBytes)} · {v.contentType === "video/webm" ? "WebM" : "MP4"} ·{" "}
                  {v.hasPoster ? t("withPoster") : t("noPoster")}
                </p>
              </div>
              {!v.published && <Badge variant="outline">{t("unpublished")}</Badge>}
              {v.url && (
                <a
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-brand-deep underline-offset-4 hover:underline"
                >
                  {t("open")}
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
