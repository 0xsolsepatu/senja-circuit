// Senja Circuit — the hand-in program (Node 22, standard library only).
//
// It assembles the entry in the output directory: a verbatim copy of game/
// and screenshots/ from beside this file, plus /output/dossier.json, the
// summary the judge reads, written by the kit's vendored library
// (vendor/makefun-game.ts, unchanged). Run it as:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output; inside the
// grader /output is used as-is. The program is deliberately deterministic:
// the same repository always produces the same dossier bytes.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Copy one tree, refusing anything that is not a plain file or directory.
function copyTree(src: string, dst: string, label: string): void {
  if (!existsSync(src)) fail(`${label}/ is missing beside main.ts`);
  mkdirSync(dst, { recursive: true });
  const walk = (dir: string, rel: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const from = join(dir, entry.name);
      const to = join(dst, rel, entry.name);
      if (entry.isDirectory()) {
        mkdirSync(to, { recursive: true });
        walk(from, join(rel, entry.name));
      } else if (entry.isFile()) {
        cpSync(from, to);
      } else {
        fail(`${label}/${join(rel, entry.name)} is not a plain file or directory`);
      }
    }
  };
  walk(src, '');
}

// A short, human-readable report of every dossier rule the entry breaks, so
// a local run says what is wrong instead of only the first refusal.
function refusals(): string[] {
  const found: string[] = [];
  const gameDir = join(out, 'game');
  const countFiles = (dir: string): number => {
    let total = 0;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      total += 1;
      if (e.isDirectory()) total += countFiles(join(dir, e.name));
    }
    return total;
  };
  if (!existsSync(join(gameDir, 'index.html'))) found.push('game/index.html is missing');
  else if (lstatSync(join(gameDir, 'index.html')).size > INDEX_HTML_MAX_BYTES) {
    found.push(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  if (existsSync(gameDir) && countFiles(gameDir) > 993) found.push('game/ holds more than 993 files and directories');
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('screenshots/ holds no image');
    if (shots.length > DOSSIER_MAX_IMAGES) found.push(`screenshots/ holds ${shots.length} files (max ${DOSSIER_MAX_IMAGES})`);
    for (const name of shots) {
      if (lstatSync(join(shotsDir, name)).size > DOSSIER_MAX_BYTES) {
        found.push(`screenshots/${name} is over ${DOSSIER_MAX_BYTES} bytes`);
      }
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`screenshots/${name} has a name outside letters, digits and . _ -`);
      }
    }
  }
  return found;
}

mkdirSync(out, { recursive: true });
copyTree(join(here, 'game'), join(out, 'game'), 'game');
copyTree(join(here, 'screenshots'), join(out, 'screenshots'), 'screenshots');

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${Buffer.byteLength(dossier)} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const extra = refusals();
  const lines = ['no dossier.json written: buildDossier refuses this entry:'];
  for (const line of extra) lines.push(`  ${line}`);
  lines.push(`(buildDossier stopped at: ${err.message})`);
  if (extra.length === 0) lines.push('  (no other refusal found by the local check)');
  fail(lines.join('\n'));
}

// Keep the game tree under the platform cap: game/ paths are at most 1000 bytes.
const longPaths: string[] = [];
const scanPaths = (dir: string, rel: string): void => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) longPaths.push(p);
    if (e.isDirectory()) scanPaths(join(dir, e.name), p);
  }
};
scanPaths(join(out, 'game'), '');
if (longPaths.length > 0) fail(`game/ paths over ${GAME_PATH_MAX_BYTES} bytes: ${longPaths.slice(0, 3).join(', ')}`);
console.log('hand-in ready in', out);
