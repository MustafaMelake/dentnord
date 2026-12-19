import { existsSync } from "node:fs";
import { join } from "node:path";

import { getTranslations } from "next-intl/server";
import { cacheLife } from "next/cache";

import { MagneticButton } from "@/components/motion/magnetic";
import { Reveal } from "@/components/motion/reveal";
import { ButtonLink } from "@/components/shared/button";
import { Container } from "@/components/shared/container";
import { Missing } from "@/components/shared/missing";
import { SectionLabel } from "@/components/shared/section-label";
import { GuideViewerLazy } from "@/components/three/guide-viewer-lazy";

import { hasGaps, type HomeCopy } from "./home-copy";

const MODEL_PATH = "/models/guide.glb";

/** Uses the real model once public/models/guide.glb exists (checked at build), else the demo guide. */
async function getGuideModelUrl() {
  "use cache";
  cacheLife("max");
  return existsSync(join(process.cwd(), "public", "models", "guide.glb")) ? MODEL_PATH : null;
}

export async function GuideCard({
  copy,
}: {
  copy: HomeCopy<"guideLabel" | "guideTitle" | "guideBody" | "guideCta">;
}) {
  const [t, modelUrl] = await Promise.all([getTranslations("home.guide3d"), getGuideModelUrl()]);
  // The callouts point at parts of the demo guide; a real file has its own geometry.
  const callouts = modelUrl
    ? undefined
    : { sleeve: t("parts.sleeve"), resin: t("parts.resin"), window: t("parts.window") };
  return (
    <section
      aria-labelledby={copy.guideTitle ? "guide3d-title" : undefined}
      className="relative isolate overflow-hidden pt-20 sm:pt-28 lg:pt-32"
    >
      {/* The page itself deepens behind the model: clear resin needs a tone behind it to be seen. */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 -z-10 h-4/5 bg-linear-to-b from-transparent to-[color-mix(in_oklab,var(--color-brand-soft),var(--color-brand)_18%)] to-85%"
      />
      <Container>
        <Reveal amount={0.1} className="grid gap-x-8 gap-y-6 lg:grid-cols-12 lg:items-end">
          <div className="flex flex-col gap-5 lg:col-span-7">
            {copy.guideLabel && <SectionLabel>{copy.guideLabel}</SectionLabel>}
            {copy.guideTitle && (
              <h2 id="guide3d-title" className="max-w-[14ch] text-display-xl">
                {copy.guideTitle}
              </h2>
            )}
          </div>
          <div className="flex flex-col items-start gap-6 lg:col-span-5 xl:col-span-4 xl:col-start-9">
            {copy.guideBody && (
              <p className="max-w-[46ch] text-lead text-ink-muted">{copy.guideBody}</p>
            )}
            {copy.guideCta && (
              <MagneticButton className="w-fit">
                <ButtonLink href="/portal/cases/new" variant="primary" size="lg" icon>
                  {copy.guideCta}
                </ButtonLink>
              </MagneticButton>
            )}
            {hasGaps(copy) && <Missing field="homePage.guide" />}
          </div>
        </Reveal>
      </Container>
      <div className="relative mx-auto mt-6 h-112 w-full max-w-[84rem] sm:h-136 lg:mt-2 lg:h-[44rem]">
        <GuideViewerLazy
          modelUrl={modelUrl}
          label={t("viewerLabel")}
          posterLabel={t("poster")}
          callouts={callouts}
        />
      </div>
    </section>
  );
}
