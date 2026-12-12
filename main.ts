// The Paper Sea — hand-in program (Node 22+, standard library only).
//
// Copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR (default
// /output) and writes dossier.json with buildDossier from the kit's
// vendored library (vendor/makefun-game.ts, unchanged), under the
// bounty's caps — the same call the scorer re-runs and compares byte
// for byte. Deterministic: same repository in, same dossier out.
// Exits non-zero on any missing or oversized piece.

import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const MAX_SCREENSHOT_BYTES = 256 * 1024;

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function listFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFiles(full));
    else if (entry.isFile()) found.push(full);
  }
  return found.sort();
}

function stageFile(source: string, dest: string): { path: string; bytes: number; sha256: string } {
  const data = readFileSync(source);
  mkdirSync(dirname(dest), { recursive: true });
  chmodSync(dirname(dest), 0o755);
  // Write fresh bytes (never copyFileSync): the grader mounts the repo
  // read-only, and a copied file would keep its read-only mode.
  writeFileSync(dest, data);
  chmodSync(dest, 0o644);
  return { path: relative(outDir, dest).split(sep).join("/"), bytes: data.length };
}

const gameDir = join(root, "game");
const shotsDir = join(root, "screenshots");
if (!existsSync(join(gameDir, "index.html"))) fail("game/index.html is missing");
if (!existsSync(shotsDir)) fail("screenshots/ is missing");

const screenshots = listFiles(shotsDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
if (screenshots.length < 3 || screenshots.length > 4) {
  fail(`expected 3 or 4 screenshots, found ${screenshots.length}`);
}
for (const shot of screenshots) {
  const size = statSync(shot).size;
  if (size > MAX_SCREENSHOT_BYTES) {
    fail(`screenshot ${relative(root, shot)} is ${size} bytes, over the ${MAX_SCREENSHOT_BYTES} cap`);
  }
}

// The game must play offline: refuse to hand in a build that reaches
// for the network from its own files.
for (const file of listFiles(gameDir)) {
  if (!/\.(html|css|js)$/i.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (/https?:\/\//i.test(text) || /\bfetch\s*\(/.test(text) || /XMLHttpRequest/.test(text)) {
    fail(`${relative(root, file)} references the network; the game must play offline`);
  }
}

mkdirSync(outDir, { recursive: true });

const stagedGame = listFiles(gameDir).map((file) =>
  stageFile(file, join(outDir, "game", relative(gameDir, file))));
const stagedShots = screenshots.map((file) =>
  stageFile(file, join(outDir, "screenshots", relative(shotsDir, file))));

// The dossier the judge reads: screenshots plus the game's source,
// built by the kit's own library from the staged copy, so the bytes
// describe the files beside it. Caps are the bounty's gate caps.
const dossierBytes = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, "dossier.json"), dossierBytes);
chmodSync(join(outDir, "dossier.json"), 0o644);

const totalBytes = [...stagedGame, ...stagedShots].reduce((sum, f) => sum + f.bytes, 0);
console.log(
  `The Paper Sea: staged ${stagedGame.length} game files and ${stagedShots.length} ` +
  `screenshots (${totalBytes} bytes), dossier.json ${dossierBytes.length} bytes -> ${outDir}`,
);
