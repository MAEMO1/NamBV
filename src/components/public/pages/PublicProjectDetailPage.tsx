import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { getV2ProjectBySlug } from '@/lib/v2/public-data';
import { getV2UiCopy, isV2Locale } from '@/lib/v2/locale';
import { Link } from '@/i18n/routing';

const projectDetailCopy = {
  nl: {
    back: 'Alle projecten',
    location: 'Locatie',
    year: 'Jaar',
    type: 'Type',
    duration: 'Duur',
    surface: 'Oppervlakte',
    challenge: 'Uitdaging',
    approach: 'Aanpak',
    result: 'Resultaat',
    closing: 'Een gelijkaardige renovatie in gedachten?',
  },
  fr: {
    back: 'Tous les projets',
    location: 'Lieu',
    year: 'Année',
    type: 'Type',
    duration: 'Durée',
    surface: 'Surface',
    challenge: 'Défi',
    approach: 'Approche',
    result: 'Résultat',
    closing: 'Vous envisagez une rénovation similaire ?',
  },
  en: {
    back: 'All projects',
    location: 'Location',
    year: 'Year',
    type: 'Type',
    duration: 'Duration',
    surface: 'Surface',
    challenge: 'Challenge',
    approach: 'Approach',
    result: 'Result',
    closing: 'Planning a similar renovation?',
  },
} as const;

type GalleryImage = { imageUrl: string; alt?: string | null };

// Gallery rhythm: one wide photo, then two pairs, repeated. A pair that ends up
// with a single photo is shown wide instead of leaving a gap.
function toGalleryRows<T>(images: T[]) {
  const rows: T[][] = [];
  let index = 0;
  let step = 0;
  while (index < images.length) {
    const size = step % 3 === 0 ? 1 : 2;
    rows.push(images.slice(index, index + size));
    index += size;
    step += 1;
  }
  return rows;
}

export default async function PublicProjectDetailPage({
  locale,
  slug,
}: {
  locale: string;
  slug: string;
}) {
  if (!isV2Locale(locale)) {
    return null;
  }

  const project = await getV2ProjectBySlug(slug, locale);
  if (!project) {
    notFound();
  }

  const translation = project.translation;
  const copy = projectDetailCopy[locale];
  const uiCopy = getV2UiCopy(locale);

  const facts = ([
    { label: copy.location, value: project.location },
    { label: copy.year, value: project.year ? String(project.year) : null },
    { label: copy.type, value: translation.projectType ?? project.category },
    { label: copy.duration, value: translation.duration },
    { label: copy.surface, value: translation.surface },
  ] as Array<{ label: string; value: string | null | undefined }>)
    .filter((fact): fact is { label: string; value: string } => Boolean(fact.value));

  const lead = translation.shortDescription ?? translation.description ?? null;
  // The longer description is often a copy of the short one; only show it when it adds something.
  const intro = translation.description && translation.description !== lead ? translation.description : null;

  const storySections = ([
    { title: copy.challenge, body: translation.challengeText },
    { title: copy.approach, body: translation.approachText },
    { title: copy.result, body: translation.resultText },
  ] as Array<{ title: string; body: string | null | undefined }>)
    .filter((section): section is { title: string; body: string } => Boolean(section.body));

  const coverAlt = project.images.find((image) => image.imageUrl === project.coverImageUrl)?.alt ?? translation.title;
  const galleryRows = toGalleryRows<GalleryImage>(
    project.images.filter((image) => image.imageUrl !== project.coverImageUrl),
  );

  return (
    <>
      <section className="container-wide pt-32 md:pt-40">
        <Link
          href="/projecten"
          locale={locale}
          className="inline-flex items-center gap-2 rounded-full text-sm font-medium text-noir-500 transition-colors hover:text-noir-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {copy.back}
        </Link>

        <div className="mt-10 grid gap-6 lg:mt-14 lg:grid-cols-12 lg:items-end lg:gap-12">
          <h1 className="font-display text-display-xl font-bold text-noir-900 lg:col-span-7">
            {translation.title}
          </h1>
          {lead ? (
            <p className="max-w-[46ch] text-lg leading-8 text-noir-600 lg:col-span-5 lg:pb-2">
              {lead}
            </p>
          ) : null}
        </div>
      </section>

      {project.coverImageUrl ? (
        <div className="container-wide mt-10 md:mt-14">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-noir-100 sm:aspect-[3/2] lg:aspect-[16/9]">
            <Image
              src={project.coverImageUrl}
              alt={coverAlt}
              fill
              priority
              sizes="(min-width: 1440px) 1376px, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      ) : null}

      <section className="container-wide py-20 md:py-28">
        <div className="grid gap-14 lg:grid-cols-12 lg:gap-12">
          <aside className="lg:sticky lg:top-32 lg:col-span-4 lg:self-start">
            <dl className="divide-y divide-noir-200 border-y border-noir-200">
              {facts.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-6 py-4">
                  <dt className="text-sm text-noir-500">{fact.label}</dt>
                  <dd className="text-right font-medium text-noir-900">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </aside>

          <div className="lg:col-span-7 lg:col-start-6">
            {intro ? (
              <p className="mb-14 max-w-[58ch] font-display text-display-sm font-medium text-noir-800">
                {intro}
              </p>
            ) : null}
            <div className="space-y-14">
              {storySections.map((section) => (
                <section key={section.title}>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-noir-900">
                    {section.title}
                  </h2>
                  <p className="mt-4 max-w-[62ch] text-lg leading-8 text-noir-600">{section.body}</p>
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>

      {galleryRows.length > 0 ? (
        <section className="container-wide space-y-4 pb-20 md:space-y-6 md:pb-28" aria-label={translation.title}>
          {galleryRows.map((row, rowIndex) => (
            <div key={rowIndex} className={`grid gap-4 md:gap-6 ${row.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {row.map((image) => (
                <div
                  key={image.imageUrl}
                  className={`relative overflow-hidden rounded-2xl bg-noir-100 ${
                    row.length > 1 ? 'aspect-[3/2]' : 'aspect-[3/2] lg:aspect-[16/9]'
                  }`}
                >
                  <Image
                    src={image.imageUrl}
                    alt={image.alt ?? translation.title}
                    fill
                    sizes={row.length > 1 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 1440px) 1376px, 100vw'}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          ))}
        </section>
      ) : null}

      <section className="container-wide">
        <div className="flex flex-col gap-6 border-t border-noir-200 py-14 md:flex-row md:items-center md:justify-between md:py-20">
          <p className="font-display text-display-sm font-semibold text-noir-900">{copy.closing}</p>
          <Link
            href="/afspraak"
            locale={locale}
            className="inline-flex w-fit items-center gap-2 rounded-full bg-accent-600 px-7 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
          >
            {uiCopy.common.bookAppointment}
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>
    </>
  );
}
