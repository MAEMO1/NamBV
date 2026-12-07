// Zet het project "Woning in Gavere" online: uploadt de foto's naar
// Supabase Storage en schrijft project, vertalingen en foto's naar de database,
// precies zoals ze in src/lib/v2/defaults.ts staan.
//
// De foto's zijn verkoopfoto's van Smart Brokers; hun watermerk is weggesneden
// met hun toestemming, metadata is verwijderd en ze zijn omgezet naar WebP
// (1440x960). Geen straatnaam, huisnummer of luchtfoto: het adres mag
// nergens te herleiden zijn. Ze staan niet in de repo, net als de andere projectfoto's.
//
// Gebruik:
//   npx tsx scripts/add-project-woning-gavere.ts --photos <map>           proefdraai, schrijft niets
//   npx tsx scripts/add-project-woning-gavere.ts --photos <map> --apply   uploadt en schrijft
//   ... --apply --upload-only                                            alleen de foto's, nog geen project
//
// Opnieuw draaien is veilig: foto's worden overschreven en het project wordt
// bijgewerkt in plaats van dubbel aangemaakt.

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';
import { defaultProjects } from '../src/lib/v2/defaults';

const SLUG = 'woning-gavere';
const BUCKET = 'project-photos';
const APPLY = process.argv.includes('--apply');

function argValue(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function storagePathOf(imageUrl: string) {
  const marker = `/object/public/${BUCKET}/`;
  const path = imageUrl.split(marker)[1];
  if (!path) {
    throw new Error(`Geen ${BUCKET}-URL: ${imageUrl}`);
  }
  return path;
}

async function main() {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }

  const photosDir = argValue('--photos');
  if (!photosDir) {
    throw new Error('Geef de map met de foto\'s mee: --photos <map>');
  }

  const project = defaultProjects.find((entry) => entry.slug === SLUG);
  if (!project) {
    throw new Error(`Project ${SLUG} ontbreekt in src/lib/v2/defaults.ts`);
  }

  const uploads = project.images.map((image) => {
    const storagePath = storagePathOf(image.imageUrl);
    const localFile = join(photosDir, storagePath.split('/').pop()!);
    if (!existsSync(localFile)) {
      throw new Error(`Foto ontbreekt: ${localFile}`);
    }
    return { storagePath, localFile, publicUrl: image.imageUrl };
  });

  const prisma = new PrismaClient();
  const existing = await prisma.v2Project.findUnique({
    where: { slug: SLUG },
    include: { images: true, translations: true },
  });

  console.log(`${APPLY ? 'UITVOEREN' : 'PROEFDRAAI'}: ${SLUG}`);
  console.log(existing
    ? `  project bestaat al (${existing.translations.length} vertalingen, ${existing.images.length} foto's) en wordt bijgewerkt`
    : '  project is nieuw en wordt aangemaakt');
  console.log(`  ${project.translations.length} vertalingen: ${project.translations.map((t) => `${t.locale} "${t.title}"`).join(', ')}`);
  console.log(`  ${uploads.length} foto's naar ${BUCKET}/${uploads[0].storagePath.split('/')[0]}/`);
  for (const upload of uploads) {
    console.log(`    ${upload.storagePath}`);
  }

  if (!APPLY) {
    console.log('Niets geschreven. Voeg --apply toe om uit te voeren.');
    await prisma.$disconnect();
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY zijn nodig');
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  for (const upload of uploads) {
    const body = await readFile(upload.localFile);
    const result = await supabase.storage.from(BUCKET).upload(upload.storagePath, body, {
      contentType: 'image/webp',
      upsert: true,
    });
    if (result.error) {
      throw new Error(`Upload mislukt voor ${upload.storagePath}: ${result.error.message}`);
    }
    const check = await fetch(upload.publicUrl, { method: 'HEAD' });
    if (!check.ok) {
      throw new Error(`Foto niet bereikbaar na upload (${check.status}): ${upload.publicUrl}`);
    }
    console.log(`  geüpload ${upload.storagePath}`);
  }

  if (process.argv.includes('--upload-only')) {
    console.log('Alleen foto\'s geüpload; project niet naar de database geschreven.');
    await prisma.$disconnect();
    return;
  }

  const fields = {
    category: project.category,
    location: project.location,
    year: project.year,
    featured: project.featured,
    isPublished: project.isPublished,
    sortOrder: project.sortOrder,
    coverImageUrl: project.coverImageUrl ?? null,
  };

  await prisma.$transaction(async (tx) => {
    const saved = await tx.v2Project.upsert({
      where: { slug: SLUG },
      create: { slug: SLUG, ...fields },
      update: fields,
    });
    await tx.v2ProjectTranslation.deleteMany({ where: { projectId: saved.id } });
    await tx.v2ProjectImage.deleteMany({ where: { projectId: saved.id } });
    await tx.v2ProjectTranslation.createMany({
      data: project.translations.map((translation) => ({ ...translation, projectId: saved.id })),
    });
    await tx.v2ProjectImage.createMany({
      data: project.images.map((image) => ({
        imageUrl: image.imageUrl,
        alt: image.alt ?? null,
        caption: image.caption ?? null,
        sortOrder: image.sortOrder,
        kind: image.kind ?? 'gallery',
        projectId: saved.id,
      })),
    });
  });

  console.log('Klaar. De projectpagina\'s vernieuwen binnen het uur (revalidate 3600).');
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
