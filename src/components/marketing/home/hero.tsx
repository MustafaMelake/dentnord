import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { FadeIn } from "@/components/motion/fade-in";
import { ScrollDrift } from "@/components/motion/scroll-drift";
import { SplitText } from "@/components/motion/split-text";
import { ArrowCircle, ButtonLink } from "@/components/shared/button";
import { Chip } from "@/components/shared/chip";
import { Container } from "@/components/shared/container";
import { Missing } from "@/components/shared/missing";
import { SiteImage } from "@/components/shared/site-image";
import { ImplantHero } from "@/components/three/implant-hero";
import { Link } from "@/i18n/navigation";
import { fillPlaceholders, localized } from "@/lib/utils";
import type { PublicImage } from "@/server/queries/media";

import { hasGaps, type HomeCopy } from "./home-copy";
// Default hero photo while no hero image is set in /admin/settings (an uploaded one always wins).
// Unsplash, free licence: "Dentist crafting a dental prosthesis with tools" by Adrian Sulyok,
// https://unsplash.com/photos/6dvjlBU3pQQ (credits: docs/image-credits.md).
import heroLab from "./hero-lab.webp";

type HeroProps = {
  locale: string;
  copy: HomeCopy<
    | "heroTrust"
    | "heroTitle"
    | "heroSubtitle"
    | "heroPrimaryCta"
    | "heroSecondaryCta"
    | "heroDoctorRole"
    | "heroDoctorExperience"
  >;
  guideTypes: { id: string; name: unknown }[];
  clinics: number | null;
  yearsExperience: number | null;
  doctorName: string;
  image: PublicImage | null;
  doctorPhoto: PublicImage | null;
};

// Content left empty in the admin is hidden here; admins see a "Missing: …" marker instead.
export async function Hero({
  locale,
  copy,
  guideTypes,
  clinics,
  yearsExperience,
  doctorName,
  image,
  doctorPhoto,
}: HeroProps) {
  const t = await getTranslations("home.hero");
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);

  return (
    // data-over-hero: the fixed header renders transparent with white text while over this section.
    <section
      data-over-hero=""
      aria-labelledby={copy.heroTitle ? "hero-title" : undefined}
      className="p-2 sm:p-3"
    >
      <div className="relative isolate flex min-h-[calc(100svh-1rem)] flex-col overflow-hidden rounded-media bg-ink text-white sm:min-h-[calc(100svh-1.5rem)] sm:rounded-media-lg lg:min-h-[44rem]">
        {/* Background photo drifts slower than the page (parallax). Phones and tablets: a photo band
            at the top, clear of the text, so the photo is actually seen (full-bleed behind the text, a
            portrait crop of a landscape photo showed only a blurred hand). Desktop: full-bleed. */}
        <div className="absolute inset-x-0 top-0 -z-10 h-88 overflow-hidden sm:h-104 lg:inset-0 lg:h-auto">
          <ScrollDrift>
            {image ? (
              <SiteImage
                image={image}
                locale={locale}
                tone="dark"
                priority
                sizes="100vw"
                imageClassName="lg:blur-[3px]"
              />
            ) : (
              <>
                <Image
                  src={heroLab}
                  alt={t("defaultImageAlt")}
                  fill
                  priority
                  sizes="100vw"
                  placeholder="blur"
                  className="object-cover object-[72%_40%] lg:object-[30%_50%] lg:blur-[3px]"
                />
                <div className="absolute top-24 right-4 z-10 sm:top-28 lg:top-32">
                  <Missing field="images.hero" tone="dark" />
                </div>
              </>
            )}
          </ScrollDrift>
        </div>
        {/* Desktop: the photo steps back behind the implant (soft focus, tinted in the brand's deep
            blue), so the sharp 3D model reads in front of it. */}
        <div aria-hidden className="absolute inset-0 -z-10 hidden bg-brand-deep/60 lg:block" />
        {/* Below lg: the photo band fades into the dark background the text sits on. */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 -z-10 h-88 bg-linear-to-b from-transparent from-35% via-ink/45 via-70% to-ink sm:h-104 lg:hidden"
        />
        {/* Keeps white text legible once the real photo is in. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 hidden bg-[linear-gradient(100deg,rgb(11_27_43/0.72)_0%,rgb(11_27_43/0.35)_45%,rgb(11_27_43/0)_75%)] lg:block"
        />
        {/* Behind the transparent header (white nav, account control, DA/EN): the side scrim above
            fades out to the right, so a light image there would swallow it. Top band only. */}
        <div
          aria-hidden
          data-hero-top-scrim=""
          className="absolute inset-x-0 top-0 -z-10 h-52 bg-linear-to-b from-ink/70 via-ink/40 via-45% to-transparent sm:h-56 lg:h-64"
        />

        <ImplantHero className="absolute top-28 right-[2%] bottom-4 -z-10 hidden w-[42%] lg:block xl:right-[5%]" />

        <Container className="flex flex-1 flex-col pt-28 pb-5 sm:pt-32 sm:pb-8 lg:pt-36">
          {clinics !== null ? (
            copy.heroTrust && (
              <FadeIn delay={0.05}>
                <p className="text-sm text-white/85">
                  {fillPlaceholders(copy.heroTrust, { count: fmt(clinics) })}
                </p>
              </FadeIn>
            )
          ) : (
            <Missing field="stats.clinics" tone="dark" />
          )}

          <div className="flex flex-1 flex-col justify-end gap-8 pt-48 sm:pt-60 lg:pt-20">
            <div className="flex max-w-3xl flex-col gap-6">
              {copy.heroTitle && (
                <SplitText
                  as="h1"
                  id="hero-title"
                  trigger="load"
                  delay={0.1}
                  text={copy.heroTitle}
                  className="max-w-[13ch] text-display-2xl"
                />
              )}
              {copy.heroSubtitle && (
                <FadeIn delay={0.45}>
                  <p className="max-w-[46ch] text-lead text-white/85">{copy.heroSubtitle}</p>
                </FadeIn>
              )}
              {(copy.heroPrimaryCta || copy.heroSecondaryCta) && (
                <FadeIn
                  delay={0.55}
                  className="grid grid-cols-1 gap-3 min-[26rem]:flex min-[26rem]:flex-wrap min-[26rem]:items-center"
                >
                  {copy.heroPrimaryCta && (
                    <ButtonLink href="/portal/cases/new" variant="light" size="lg" icon>
                      {copy.heroPrimaryCta}
                    </ButtonLink>
                  )}
                  {copy.heroSecondaryCta && (
                    <ButtonLink href="/services" variant="glass" size="lg">
                      {copy.heroSecondaryCta}
                    </ButtonLink>
                  )}
                </FadeIn>
              )}
              {hasGaps(copy) && <Missing field="homePage.hero" tone="dark" />}
            </div>

            <FadeIn
              delay={0.7}
              className="flex flex-col gap-6 border-t border-white/20 pt-6 lg:flex-row lg:items-end lg:justify-between"
            >
              {guideTypes.length > 0 && (
                <ul aria-label={t("guideTypesLabel")} className="flex flex-wrap gap-2">
                  {guideTypes.map((g, i) => (
                    <li key={g.id}>
                      <Chip variant={i === 0 ? "light" : "glass"}>{localized(g.name, locale)}</Chip>
                    </li>
                  ))}
                </ul>
              )}

              {doctorName ? (
                <div className="flex w-full flex-col gap-2 sm:max-w-sm lg:shrink-0">
                  <Link
                    href="/about"
                    className="group flex w-full items-center gap-4 rounded-card bg-surface p-2.5 pr-4 text-ink transition-transform duration-500 ease-spring motion-safe:hover:-translate-y-0.5"
                  >
                    <span className="relative size-[4.5rem] shrink-0 overflow-hidden rounded-xl">
                      <SiteImage image={doctorPhoto} locale={locale} sizes="72px" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-lg leading-tight font-medium tracking-[-0.02em]">
                        {doctorName}
                      </span>
                      {copy.heroDoctorRole && (
                        <span className="text-sm text-ink-muted">{copy.heroDoctorRole}</span>
                      )}
                      {yearsExperience !== null && copy.heroDoctorExperience && (
                        <span className="mt-1 font-mono text-label text-ink-muted">
                          {fillPlaceholders(copy.heroDoctorExperience, {
                            years: fmt(yearsExperience),
                          })}
                        </span>
                      )}
                    </span>
                    <ArrowCircle size="sm" className="self-start" />
                    <span className="sr-only">{t("doctor.link", { name: doctorName })}</span>
                  </Link>
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    {!doctorPhoto && <Missing field="doctor.cardPhoto" tone="dark" />}
                    {yearsExperience === null && (
                      <Missing field="stats.yearsExperience" tone="dark" />
                    )}
                  </div>
                </div>
              ) : (
                <Missing field="doctor.name" tone="dark" />
              )}
            </FadeIn>
          </div>
        </Container>
      </div>
    </section>
  );
}
