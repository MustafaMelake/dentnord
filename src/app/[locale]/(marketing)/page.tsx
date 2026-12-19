import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { CtaBand } from "@/components/marketing/home/cta-band";
import { GuideCard } from "@/components/marketing/home/guide-card";
import { Hero } from "@/components/marketing/home/hero";
import type { HomeTextKey } from "@/components/marketing/home/home-copy";
import { routing } from "@/i18n/routing";
import { localized } from "@/lib/utils";
import { getActiveGuideTypes } from "@/server/queries/catalog";
import { getImages } from "@/server/queries/media";
import {
  getDoctorSetting,
  getHomePageSetting,
  getImagesSetting,
  getStatsSetting,
  type HomePageSetting,
} from "@/server/queries/site-settings";

// Short on purpose: the hero, the 3D guide and one call to action. Services, About and Contact have
// their own pages (the other sections in components/marketing/home are not rendered at the moment).
// Every text on this page comes from /admin/pages/home (SiteSetting "page.home"); the facts (numbers,
// doctor, photos) from /admin/settings. Empty texts are hidden; admins see "Missing: …" markers.

/** The given texts in the visitor's language (the other language when one is empty). */
function homeCopy<K extends HomeTextKey>(home: HomePageSetting, locale: string, keys: K[]) {
  return Object.fromEntries(keys.map((k) => [k, localized(home[k], locale)])) as Record<K, string>;
}

export async function generateMetadata(): Promise<Metadata> {
  const [locale, tMeta, home] = await Promise.all([
    getLocale(),
    getTranslations("metadata"),
    getHomePageSetting(),
  ]);
  const { metaTitle, metaDescription } = homeCopy(home, locale, ["metaTitle", "metaDescription"]);
  const title = metaTitle || "Dentnord";
  const description = metaDescription || undefined;
  const ogLocales = { da: "da_DK", en: "en_GB" } as const;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: `/${locale}`,
      languages: {
        ...Object.fromEntries(routing.locales.map((l) => [l, `/${l}`])),
        "x-default": `/${routing.defaultLocale}`,
      },
    },
    openGraph: {
      type: "website",
      siteName: "Dentnord",
      url: `/${locale}`,
      title,
      description,
      locale: tMeta("ogLocale"),
      alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => ogLocales[l]),
    },
  };
}

export default async function HomePage() {
  const [locale, home, guideTypes, stats, doctor, siteImages] = await Promise.all([
    getLocale(),
    getHomePageSetting(),
    getActiveGuideTypes(),
    getStatsSetting(),
    getDoctorSetting(),
    getImagesSetting(),
  ]);
  const copy = <K extends HomeTextKey>(...keys: K[]) => homeCopy(home, locale, keys);
  const images = await getImages([siteImages.heroId, doctor.cardPhotoId]);
  const img = (id: string | null) => (id ? (images[id] ?? null) : null);

  return (
    <main>
      <Hero
        locale={locale}
        copy={copy(
          "heroTrust",
          "heroTitle",
          "heroSubtitle",
          "heroPrimaryCta",
          "heroSecondaryCta",
          "heroDoctorRole",
          "heroDoctorExperience",
        )}
        guideTypes={guideTypes}
        clinics={stats.clinics}
        yearsExperience={stats.yearsExperience}
        doctorName={doctor.name}
        image={img(siteImages.heroId)}
        doctorPhoto={img(doctor.cardPhotoId)}
      />
      <GuideCard copy={copy("guideLabel", "guideTitle", "guideBody", "guideCta")} />
      <CtaBand copy={copy("ctaTitle", "ctaBody", "ctaPrimary", "ctaSecondary")} />
    </main>
  );
}
