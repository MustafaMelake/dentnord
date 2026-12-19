import { MagneticButton } from "@/components/motion/magnetic";
import { Unveil } from "@/components/motion/unveil";
import { ButtonLink } from "@/components/shared/button";
import { Container } from "@/components/shared/container";
import { Missing } from "@/components/shared/missing";

import { hasGaps, type HomeCopy } from "./home-copy";
import { PlanDrawing } from "./plan-drawing";

/**
 * Closing section: edge to edge, sitting directly on the footer (the negative margin cancels the
 * footer's own gap). Without a heading it is left out (admins see a marker).
 */
export function CtaBand({
  copy,
}: {
  copy: HomeCopy<"ctaTitle" | "ctaBody" | "ctaPrimary" | "ctaSecondary">;
}) {
  if (!copy.ctaTitle) {
    return (
      <Container className="pt-6 sm:pt-10">
        <Missing field="homePage.cta" />
      </Container>
    );
  }
  return (
    <section
      aria-labelledby="cta-title"
      className="relative isolate -mb-24 overflow-hidden bg-brand-deep text-white"
    >
      <Container className="grid lg:min-h-[36rem] lg:grid-cols-12 lg:items-center">
        <div className="flex flex-col justify-center gap-6 pt-20 pb-12 sm:pt-28 lg:col-span-7 lg:py-24">
          <h2 id="cta-title" className="max-w-[12ch] text-display-xl">
            {copy.ctaTitle}
          </h2>
          {copy.ctaBody && <p className="max-w-[40ch] text-lead text-white/80">{copy.ctaBody}</p>}
          <div className="mt-4 flex flex-wrap gap-3 empty:hidden">
            {copy.ctaPrimary && (
              <MagneticButton>
                <ButtonLink href="/portal/cases/new" variant="light" size="lg" icon>
                  {copy.ctaPrimary}
                </ButtonLink>
              </MagneticButton>
            )}
            {copy.ctaSecondary && (
              <ButtonLink href="/contact" variant="glass" size="lg">
                {copy.ctaSecondary}
              </ButtonLink>
            )}
          </div>
          {hasGaps(copy) && <Missing field="homePage.cta" tone="dark" />}
        </div>
        <Unveil className="mx-auto w-full max-w-72 pb-14 sm:max-w-88 sm:pb-20 lg:col-span-5 lg:mr-0 lg:max-w-[27rem] lg:pb-0">
          <PlanDrawing className="h-auto w-full mask-y-from-90% mask-x-from-88% text-brand-soft" />
        </Unveil>
      </Container>
    </section>
  );
}
