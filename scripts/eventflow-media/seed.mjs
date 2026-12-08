#!/usr/bin/env node
/**
 * Seeds event artwork into the local media store using the same
 * content-addressed key scheme as catalog-service ArtworkStorageService:
 *   events/<eventId>/<sha256-12>.<ext>
 *
 * Usage (from repo root, Node 18+):
 *   node scripts/eventflow-media/seed.mjs <mediaDir>
 *
 * <mediaDir> is the host directory bind-mounted to /app/media in the
 * catalog-service container (EVENTFLOW_MEDIA_HOST_DIR, default
 * ./data/eventflow-media). The script copies each manifest image to its
 * content-addressed key and prints the SQL UPDATEs to apply to catalog_db.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const manifest = JSON.parse(readFileSync(join(here, 'seed-manifest.json'), 'utf8'));
const mediaDir = resolve(process.argv[2] ?? join(repoRoot, 'data', 'eventflow-media'));

const updates = [];
for (const [eventId, file] of Object.entries(manifest.events)) {
  const src = join(repoRoot, manifest.artworkDir, file);
  const bytes = readFileSync(src);
  const ext = file.slice(file.lastIndexOf('.') + 1).toLowerCase();
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  const key = `events/${eventId}/${version}.${ext}`;
  const dest = join(mediaDir, ...key.split('/'));
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  updates.push(
    `UPDATE events SET artwork_key = '${key}' WHERE id = '${eventId}';`,
  );
  console.log(`${file} -> ${key}`);
}

console.log('\nApply to catalog_db (docker exec eventflow-catalog-db psql -U eventflow -d catalog_db):\n');
console.log(updates.join('\n'));
