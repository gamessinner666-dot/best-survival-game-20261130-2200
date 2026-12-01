// SALTGLASS entry hand-in script (Node 22, standard library only).
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output) and builds dossier.json.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectoryIfPresent(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  if (existsSync(src)) {
    cpSync(src, dst, { recursive: true });
  }
}

function handInEntry(): void {
  mkdirSync(outDir, { recursive: true });
  copyDirectoryIfPresent(join(repoRoot, 'game'), join(outDir, 'game'));
  copyDirectoryIfPresent(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));

  try {
    const dossierBytes = buildDossier(outDir, DOSSIER_CAPS);
    writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`SALTGLASS dossier error: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

handInEntry();
