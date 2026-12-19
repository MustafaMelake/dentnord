import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { PageCta } from "@/components/marketing/pages/page-cta";
import { PageHero } from "@/components/marketing/pages/page-hero";
import { Paragraphs } from "@/components/marketing/pages/paragraphs";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { Missing } from "@/components/shared/missing";
import { SiteImage } from "@/components/shared/site-image";
import { localized } from "@/lib/utils";
import { getImages } from "@/server/queries/media";
import { getAboutPageSetting } from "@/server/queries/site-settings";

// About: a short "who we are", with every text from /admin/pages/about: title, intro, the "How we
// work" body (the paragraphs), its optional photo and the call to action. The doctor's profile,
// expertise list and numbers from /admin/settings are left out to keep the page short.

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t, page] = await Promise.all([
    getLocale(),
    getTranslations("pages"),
    getAboutPageSetting(),
  ]);
  return {
    title: localized(page.title, locale) || t("about"),
    description: localized(page.intro, locale) || undefined,
  };
}

export default async function AboutPage() {
  const [locale, tNav, page] = await Promise.all([
    getLocale(),
    getTranslations("nav"),
    getAboutPageSetting(),
  ]);
  const image = page.imageId ? ((await getImages([page.imageId]))[page.imageId] ?? null) : null;
  const text = (key: Exclude<keyof typeof page, "imageId" | "starter">) =>
    localized(page[key], locale);
  const body = text("approachBody");

  return (
    <main>
      <PageHero
        label={tNav("about")}
        title={text("title") || tNav("about")}
        intro={text("intro")}
        missingIntro={<Missing field="aboutPage.intro" />}
      />

      <section className="pb-16 sm:pb-24">
        {/* Same columns as PageHero, so the paragraphs continue under the intro. */}
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-x-16">
          {image && (
            <Reveal>
              <div className="relative aspect-[4/3] overflow-hidden rounded-media sm:rounded-media-lg">
                <SiteImage image={image} locale={locale} sizes="(min-width: 1024px) 58vw, 100vw" />
              </div>
            </Reveal>
          )}
          <Reveal className="lg:col-start-2">
            {body ? (
              <Paragraphs text={body} className="max-w-[46ch] text-lead text-ink" />
            ) : (
              <Missing field="aboutPage.approach" />
            )}
          </Reveal>
        </Container>
      </section>

      <PageCta
        id="about-cta"
        title={text("ctaTitle")}
        body={text("ctaBody")}
        label={text("ctaLabel")}
        href="/portal/cases/new"
        missing={
          !text("ctaTitle") || !text("ctaLabel") ? <Missing field="aboutPage.cta" /> : undefined
        }
      />
    </main>
  );
}
