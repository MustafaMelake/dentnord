"use client";

import { Film, Trash2, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useController, useFormContext } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/storage-limits";
import {
  VIDEO_MAX_BYTES,
  VIDEO_TYPES,
  type ServiceInput,
  type VideoType,
} from "@/lib/validation/admin";
import {
  createServiceVideoUpload,
  discardServiceVideoUpload,
} from "@/server/actions/admin/services";

import { useAdminError } from "./form-kit";

// A service's video. The file goes straight from the browser to the public R2 media bucket with a
// presigned PUT (Vercel's ~4.5 MB request limit never applies); the form then holds { key, token }
// and saveService checks the stored object (HEAD) before the service points at it. The old file is
// deleted when the service is saved; an upload that is never saved is deleted by the nightly cleanup.

export type AdminServiceVideo = {
  key: string;
  url: string | null;
  contentType: string;
  sizeBytes: number;
};

type Shown = { url: string | null; contentType: string; sizeBytes: number; local: boolean };

const ACCEPT = Object.keys(VIDEO_TYPES).join(",");

export function VideoField({
  serviceId,
  initial,
  configured,
  onUploadingChange,
}: {
  serviceId: string | null;
  initial: AdminServiceVideo | null;
  configured: boolean;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const t = useTranslations("admin.services.video");
  const fieldError = useAdminError();
  const { control, formState, clearErrors } = useFormContext<ServiceInput>();
  const { field } = useController({ control, name: "video" });
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  // Cancel pressed while the upload URL was still being requested (no XHR to abort yet).
  const cancelledRef = useRef(false);

  const [shown, setShown] = useState<Shown | null>(initial ? { ...initial, local: false } : null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uploading = progress !== null;
  const value = field.value ?? null;

  // A blob: preview of a local file is released when it is replaced or the form goes away.
  useEffect(() => {
    const url = shown?.local ? shown.url : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [shown]);
  useEffect(() => () => xhrRef.current?.abort(), []);
  useEffect(() => onUploadingChange(uploading), [uploading, onUploadingChange]);

  /** An upload made in this form and not saved yet: delete it now rather than in the nightly job. */
  function discardUnsaved() {
    if (value?.token)
      void discardServiceVideoUpload({ key: value.key, token: value.token }).catch(() => {});
  }

  async function pick(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    setError(null);
    if (!(file.type in VIDEO_TYPES)) return setError(t("errorType", { name: file.name }));
    if (file.size > VIDEO_MAX_BYTES)
      return setError(
        t("errorSize", { size: formatBytes(file.size), max: formatBytes(VIDEO_MAX_BYTES) }),
      );

    cancelledRef.current = false;
    setProgress(0);
    const start = await createServiceVideoUpload({
      serviceId,
      contentType: file.type as VideoType,
      sizeBytes: file.size,
    }).catch(() => null);
    if (cancelledRef.current) return setProgress(null);
    if (!start?.ok) {
      setProgress(null);
      const code = start?.fieldErrors?.contentType ?? start?.fieldErrors?.sizeBytes;
      setError(
        start?.error === "notConfigured"
          ? t("notConfigured")
          : code === "videoTooLarge"
            ? t("errorSize", { size: formatBytes(file.size), max: formatBytes(VIDEO_MAX_BYTES) })
            : code === "videoType"
              ? t("errorType", { name: file.name })
              : t("errorUpload"),
      );
      return;
    }

    const outcome = await put(start.data.url, file, start.data.headers);
    setProgress(null);
    if (outcome === "aborted") return;
    if (outcome === "failed") return setError(t("errorUpload"));

    discardUnsaved();
    clearErrors("video");
    field.onChange({ key: start.data.key, token: start.data.token });
    setShown({
      url: URL.createObjectURL(file),
      contentType: file.type,
      sizeBytes: file.size,
      local: true,
    });
  }

  /** XHR rather than fetch: it reports upload progress and can be aborted. */
  function put(url: string, file: File, headers: Record<string, string>) {
    return new Promise<"done" | "failed" | "aborted">((resolve) => {
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      xhr.open("PUT", url);
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.floor((e.loaded / e.total) * 100));
      };
      xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300 ? "done" : "failed");
      xhr.onerror = () => resolve("failed");
      xhr.onabort = () => resolve("aborted");
      xhr.onloadend = () => {
        if (xhrRef.current === xhr) xhrRef.current = null;
      };
      xhr.send(file);
    });
  }

  function remove() {
    discardUnsaved();
    setError(null);
    field.onChange(null);
    setShown(null);
  }

  const serverError = fieldError(formState.errors, "video");
  const message = error ?? serverError;

  return (
    <div id="field-video" className="flex scroll-mt-24 flex-col gap-1.5">
      <p className="text-sm font-medium">{t("label")}</p>
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-3 sm:flex-row sm:items-start">
        <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:w-64">
          {value && shown?.url ? (
            <video
              key={shown.url}
              src={shown.url}
              controls
              playsInline
              preload="metadata"
              aria-label={t("preview")}
              className="absolute inset-0 size-full bg-black object-contain"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-muted-foreground">
              <Film className="size-6" aria-hidden />
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {!configured ? (
            <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>
          ) : value && shown ? (
            <p className="text-sm text-muted-foreground tabular-nums" data-video-summary="">
              {shown.contentType === "video/webm" ? "WebM" : "MP4"} · {formatBytes(shown.sizeBytes)}
              {value.token ? ` · ${t("notSavedYet")}` : ""}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          )}

          {uploading ? (
            <div className="flex flex-col gap-2" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="tabular-nums">{t("uploading", { percent: progress })}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    cancelledRef.current = true;
                    xhrRef.current?.abort();
                  }}
                >
                  <X data-icon="inline-start" />
                  {t("cancel")}
                </Button>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={t("progress")}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!configured}
                onClick={() => inputRef.current?.click()}
              >
                <Upload data-icon="inline-start" />
                {value ? t("replace") : t("upload")}
              </Button>
              {value && (
                <Button type="button" size="sm" variant="ghost" onClick={remove}>
                  <Trash2 data-icon="inline-start" />
                  {t("remove")}
                </Button>
              )}
            </div>
          )}
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT}
            aria-label={t("file")}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          {message && (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {t("hint", { max: formatBytes(VIDEO_MAX_BYTES) })}
          </p>
        </div>
      </div>
    </div>
  );
}
